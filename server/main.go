// The songbook server: PocketBase plus the web page in ./pb_public and the tables in ./pb_migrations.
package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"strings"

	"github.com/pocketbase/dbx"
	"github.com/pocketbase/pocketbase"
	"github.com/pocketbase/pocketbase/apis"
	"github.com/pocketbase/pocketbase/core"
	"github.com/pocketbase/pocketbase/plugins/jsvm"
	"github.com/pocketbase/pocketbase/tools/types"
	"github.com/spf13/cobra"
)

// firstAdmin makes the login "admin" with the password from ADMIN_PASSWORD when there is no admin yet.
// After that the setting is ignored: people and passwords are looked after inside the songbook.
func firstAdmin(app core.App) error {
	if _, err := app.FindFirstRecordByData("users", "role", "admin"); err == nil {
		return nil
	}
	password := os.Getenv("ADMIN_PASSWORD")
	if len(password) < 8 {
		return fmt.Errorf("ADMIN_PASSWORD is missing or too short: choose a password of at least 8 characters")
	}
	rec, err := app.FindFirstRecordByData("users", "username", "admin")
	if err != nil {
		users, err := app.FindCollectionByNameOrId("users")
		if err != nil {
			return err
		}
		rec = core.NewRecord(users)
		rec.Set("username", "admin")
	}
	rec.Set("role", "admin")
	rec.SetPassword(password)
	if err := app.Save(rec); err != nil {
		return err
	}
	log.Print(`login "admin" is ready with the password from ADMIN_PASSWORD`)
	return nil
}

// password sets a new password from the command line, for an admin who has forgotten theirs.
func password(app *pocketbase.PocketBase) *cobra.Command {
	return &cobra.Command{
		Use: "password username new-password", Args: cobra.ExactArgs(2),
		Short: "Set a new password for somebody, and sign them out everywhere",
		RunE: func(_ *cobra.Command, args []string) error {
			rec, err := app.FindFirstRecordByData("users", "username", strings.ToLower(args[0]))
			if err != nil {
				return fmt.Errorf("there is no login %q", args[0])
			}
			if len(args[1]) < 8 {
				return fmt.Errorf("the password is too short: use at least 8 characters")
			}
			rec.SetPassword(args[1])
			if err := app.Save(rec); err != nil {
				return err
			}
			log.Printf("login %q has a new password", args[0])
			return nil
		},
	}
}

// loadSongs adds the songs in a songs.json file, skipping titles already there.
func loadSongs(app core.App, file string) error {
	raw, err := os.ReadFile(file)
	if err != nil {
		return err
	}
	var list []map[string]any
	if err := json.Unmarshal(raw, &list); err != nil {
		return err
	}
	songs, err := app.FindCollectionByNameOrId("songs")
	if err != nil {
		return err
	}
	added := 0
	err = app.RunInTransaction(func(tx core.App) error {
		for _, s := range list {
			if _, err := tx.FindFirstRecordByData("songs", "title", s["title"]); err == nil {
				continue
			}
			rec := core.NewRecord(songs)
			rec.Load(s)
			if err := tx.Save(rec); err != nil {
				return fmt.Errorf("%v: %w", s["title"], err)
			}
			added++
		}
		return nil
	})
	if err == nil {
		log.Printf("%d songs added, %d already there", added, len(list)-added)
	}
	return err
}

// setup runs before the server starts: it makes the first admin login, and loads a file of songs if one is named.
func setup(app *pocketbase.PocketBase) *cobra.Command {
	return &cobra.Command{
		Use: "setup [songs.json]", Args: cobra.MaximumNArgs(1),
		Short: "Create the first admin login (ADMIN_PASSWORD) and load songs",
		RunE: func(_ *cobra.Command, args []string) error {
			if err := app.RunAllMigrations(); err != nil {
				return err
			}
			if err := firstAdmin(app); err != nil || len(args) == 0 {
				return err
			}
			return loadSongs(app, args[0])
		},
	}
}

// comments makes sure a comment always carries the username of the person who wrote it, whatever the page sends
func comments(app core.App) {
	app.OnRecordCreateRequest("comments").BindFunc(func(e *core.RecordRequestEvent) error {
		if e.Auth != nil && e.Auth.Collection().Name == "users" {
			e.Record.Set("user", e.Auth.Id)
			e.Record.Set("author", e.Auth.GetString("username"))
			e.Record.Set("edited", "")
		}
		return e.Next()
	})
	app.OnRecordUpdateRequest("comments").BindFunc(func(e *core.RecordRequestEvent) error {
		old := e.Record.Original()
		for _, field := range []string{"song", "user", "author", "edited"} {
			e.Record.Set(field, old.Get(field))
		}
		if e.Record.GetString("text") != old.GetString("text") {
			e.Record.Set("edited", types.NowDateTime())
		}
		return e.Next()
	})
	// A person's new username goes on the comments they have already written
	app.OnRecordUpdate("users").BindFunc(func(e *core.RecordEvent) error {
		if err := e.Next(); err != nil || e.Record.GetString("username") == e.Record.Original().GetString("username") {
			return err
		}
		_, err := e.App.DB().Update("comments", dbx.Params{"author": e.Record.GetString("username")}, dbx.HashExp{"user": e.Record.Id}).Execute()
		return err
	})
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "run-as" {
		log.Fatal(runAs(os.Args[2:]))
	}
	app := pocketbase.New()
	jsvm.MustRegister(app, jsvm.Config{MigrationsDir: "pb_migrations", HooksDir: "pb_hooks"})
	comments(app)
	app.OnServe().BindFunc(func(e *core.ServeEvent) error {
		// The database dashboard and its login are for the home network only: requests that came
		// through Cloudflare carry this header, and get "not found" there.
		e.Router.BindFunc(func(r *core.RequestEvent) error {
			path := strings.ToLower(r.Request.URL.Path)
			if r.Request.Header.Get("CF-Connecting-IP") != "" && (strings.HasPrefix(path, "/_/") || path == "/_" || strings.Contains(path, "_superusers") || strings.Contains(path, "pbc_3142635823")) {
				return r.NotFoundError("", nil)
			}
			return r.Next()
		})
		static := apis.Static(os.DirFS("pb_public"), true)
		e.Router.GET("/{path...}", func(r *core.RequestEvent) error {
			// Ask for a newer page each time, so an upgrade is never mixed with old files
			r.Response.Header().Set("Cache-Control", "no-cache")
			r.Response.Header().Set("X-Robots-Tag", "noindex")
			return static(r)
		})
		return e.Next()
	})
	app.RootCmd.AddCommand(setup(app), password(app))
	if err := app.Start(); err != nil {
		log.Fatal(err)
	}
}
