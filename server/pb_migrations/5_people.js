/// <reference path="../pb_data/types.d.ts" />
// Everyone has a login of their own, looked after by the admins, and can comment on songs.
migrate((app) => {
  const admin = '@request.auth.role = "admin" && @request.auth.collectionName = "users"';
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("avatar");
  users.fields.removeByName("name");
  users.listRule = `id = @request.auth.id || (${admin})`;
  users.viewRule = users.listRule;
  users.createRule = admin;
  // An admin changes anybody, but can't take the admin role from themselves, so one always remains.
  // Everybody else changes only their own password, and has to give the old one.
  users.updateRule = `(${admin} && (id != @request.auth.id || @request.body.role:isset = false || @request.body.role = "admin"))`
    + ` || (id = @request.auth.id && @request.body.role:isset = false && @request.body.username:isset = false)`;
  users.deleteRule = `${admin} && id != @request.auth.id`;
  users.manageRule = admin; // lets an admin set a new password without knowing the old one
  app.save(users);

  // Comments on a song: everybody reads them, people change their own, an admin may delete any.
  // server/main.go fills in user, author and edited. When a person is deleted their comments stay, with the username.
  const signedIn = '@request.auth.id != "" && @request.auth.collectionName = "users"';
  const songs = app.findCollectionByNameOrId("songs");
  const comments = new Collection({
    type: "base", name: "comments",
    listRule: signedIn, viewRule: signedIn, createRule: signedIn,
    updateRule: `${signedIn} && user = @request.auth.id`,
    deleteRule: `(${signedIn} && user = @request.auth.id) || (${admin})`,
    fields: [
      { name: "song", type: "relation", collectionId: songs.id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "user", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "author", type: "text", max: 40 },
      { name: "text", type: "text", required: true, max: 5000 },
      { name: "edited", type: "date" },
      { name: "created", type: "autodate", onCreate: true },
    ],
    indexes: ["CREATE INDEX idx_comments_song ON comments (song, created)"],
  });
  app.save(comments);
  // The notes the admin used to write for the band become the first comments
  for (const song of app.findRecordsByFilter("songs", "memo != ''", "title", 0, 0)) {
    const by = app.findFirstRecordByFilter("users", "role = 'admin'");
    app.save(new Record(comments, { song: song.id, user: by.id, author: by.get("username"), text: song.get("memo") }));
  }
  songs.fields.removeByName("memo");
  app.save(songs);
}, (app) => {
  app.delete(app.findCollectionByNameOrId("comments"));
  const songs = app.findCollectionByNameOrId("songs");
  songs.fields.add(new TextField({ name: "memo", max: 5000 }));
  app.save(songs);
  const users = app.findCollectionByNameOrId("users");
  users.listRule = null; users.viewRule = "id = @request.auth.id";
  users.createRule = null; users.updateRule = null; users.deleteRule = null; users.manageRule = null;
  app.save(users);
});
