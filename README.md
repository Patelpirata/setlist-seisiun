# Setlist Seisiún

A shared songbook, lyrics with the chords above the words, setlists in the order you play them, and one place where everybody sees the same version. Made for iPads on music stands; it also works on phones and computers. 

[Demo Site](https://elpirata.dev/setlist/demo/)

| Pick a setlist | Play it |
|---|---|
| ![A setlist with a Start button beside the sidebar](docs/setlist.png) | ![A song on the dark playing screen, chords above the words](docs/playing.png) |

It is free, open source and self-hosted: one small server, one file of data, no accounts with anybody else.


## Features

**Library**
- A library page with every setlist, and the ways into songs and artists. One tap away from every screen
- A sidebar with search, songs, artists and setlists. It stays open on a tablet and slides out on a phone
- Search in titles, artists and lyrics

**Songs**
- Lyrics in Markdown with inline chords, shown above the words
- Title, artist, key, capo and tempo
- Your own key and capo for each song. With a capo, or a guitar tuned down, you see the shapes to play. Nobody else's screen changes
- An editor that shows the result beside the text as you type, and warns when another device has changed the song meanwhile

**Comments**
- Everyone can comment on a song, such as who starts or where the solo goes, from a button on the song
- Each comment shows the username and the time. People can edit or delete their own, and an admin can delete any
- When a person is deleted, their comments stay with their username on them

**People**
- A login for each bandmate, which an admin adds, edits, resets and deletes inside the app

**Setlists**
- Tap songs to add them, drag to arrange them
- Add an open song to any setlist, or choose many songs at once

**Playing**
- A dark screen with large text. Each song is sized to fill the screen
- No scrolling: a long song turns in pages, by tap, swipe or a page-turning pedal that sends arrow or Page Up/Down keys
- Larger or smaller text, and light or dark colors, remembered on each device

**On the Home Screen**
- Add it to an iPad or phone Home Screen and it opens like an app: its own icon, no browser bars

**Import**
- Paste text or choose text and Markdown files, one song or many at once
- Reads chords on the line above the words, inline chords, tablature and section names
- A checking step first: every song is shown with anything doubtful highlighted in the words. Import songs one by one or all at once

**Export**
- One song, a setlist or the whole songbook
- PDF, Word (DOCX), Markdown and a web page (HTML)
- PDF, Word and web pages use the key and capo you chose for yourself. Markdown keeps the songs as written
- Markdown files can be imported again. Comments stay in the songbook and are not exported

### Not built yet

Planned next:
- Playing without a connection: a copy of the songs on each device, brought up to date when the server can be reached

Ideas under consideration, in no promised order:
- Everyone's screen following the leader

## Users and logins

Everyone has a login of their own. An admin looks after them inside the app, under the gear, **Users and logins**: add a person, change their username or role, give them a new password, or delete them.

| Role | Can |
|---|---|
| Band member | search, read, play, export, comment, change their own password |
| Admin | all of that, and add, edit, import and delete songs, make setlists, delete any comment, look after people |

- The first admin is made when the server first starts, with the password from `ADMIN_PASSWORD`. After that the setting is ignored
- There can be several admins. An admin can't delete themselves or give up their own role, so one always remains
- A new password signs that person out on their other devices, and a deleted login stops working at once
- Nobody can sign up, and nothing is readable without signing in
- The server itself enforces who may change what, so hiding a button is never the only protection
- A device stays signed in as long as it opens the songbook at least once every five days
- Sign-in is limited to 20 tries a minute from one address

## Song format

A song is Markdown. The lines between the `---` marks hold the title, artist and key, and `capo` and `tempo` if you want them. `##` starts a section, and a chord goes in square brackets just before the syllable it falls on.

This is the whole of `demo/amazing-grace.md`:

```markdown
---
title: "Amazing Grace"
artist: "John Newton"
key: "G"
---

## Verse 1
A[G]mazing grace, how [C]sweet the [G]sound
That saved a wretch like [D]me
I [G]once was lost, but [C]now am [G]found
Was blind, but [D]now I [G]see

## Verse 2
'Twas [G]grace that taught my [C]heart to [G]fear
And grace my fears re[D]lieved
How [G]precious did that [C]grace ap[G]pear
The hour I [D]first be[G]lieved

## Verse 3
Through [G]many dangers, [C]toils and [G]snares
I have already [D]come
'Tis [G]grace hath brought me [C]safe thus [G]far
And grace will [D]lead me [G]home
```

And this is how the app shows it on the playing screen:

![Amazing Grace by John Newton, key of G, on the dark playing screen: three verses with each chord above its syllable](docs/amazing-grace.png)

## Run it

With Docker:

    mkdir seisiun && cd seisiun
    curl -fLO https://raw.githubusercontent.com/Patelpirata/setlist-seisiun/main/compose.yaml
    curl -fL https://raw.githubusercontent.com/Patelpirata/setlist-seisiun/main/.env.example -o .env
    # choose the first admin's password in .env, then:
    docker compose up -d

That downloads the image, `ghcr.io/patelpirata/setlist-seisiun`, for Intel/AMD or ARM. To build it yourself instead, run `docker build -t ghcr.io/patelpirata/setlist-seisiun:1.4.2 .` in a copy of this repository before the last step.

Then open `http://localhost:8091`. `SETUP.md` covers backups, upgrades and a forgotten admin password.

**Updating:** back up your `data` folder (`SETUP.md` says how), change the version on the `image:` line in `compose.yaml` to the newest on the [releases page](https://github.com/Patelpirata/setlist-seisiun/releases), then run:

    docker compose pull && docker compose up -d

To skip editing the number each time, use `:latest` there instead.

Without Docker (needs Go 1.27):

    cd server
    go build -o songbook .
    ADMIN_PASSWORD='choose-one' ./songbook setup
    ./songbook serve --http 0.0.0.0:8091

It starts empty. `demo/` holds three public domain songs to try the import with.

If you put it on the internet, put HTTPS in front of it.

## Use it like an app

Everybody uses the same server, whichever way they open it. Each person signs in once in each place.

**iPad and iPhone.** Open the songbook's address in Safari, tap Share, then **Add to Home Screen**. On iOS 26 leave "Open as Web App" on. No App Store or TestFlight is involved. Over plain `http://`, an app opened from the Home Screen can't save files, so exports are made from Safari; over `https://` the share sheet is there.

**Android.** In Chrome's menu, choose **Add to Home screen**. Chrome gives it a window of its own only over `https://`; over `http://` it is a shortcut to the browser.

**Computer.** Any browser will do. There is also an optional desktop app in `desktop/`, a window onto your server, which is not part of the releases. It asks for the server's address the first time and remembers it. It holds no songs, and contacts only your server. You can build it yourself on Linux, macOS or Windows (needs Node.js 22 or newer). It has been tested on Linux; the Mac version has a known problem opening:

    cd desktop
    npm install
    npm run dist        # for the system you are on; the result is in desktop/dist

## How it works

![Flow chart: signing in, finding, playing and commenting on songs, what admins can do, and what the server keeps](docs/flow-chart.png)

## How it is built

![Flow chart: devices open the web page, whose parts draw, import and export songs, and talk to one Docker container with the Go program, the rules and the SQLite database](docs/how-it-is-built.png)

**Backend.** [PocketBase](https://pocketbase.io) 0.40.6 used as a library in a small Go program (`server/main.go`). It provides the logins, the JSON API and an SQLite database. The program adds the first admin login, the username on each comment, loading songs from a file, serving the page, and hiding the database dashboard from visitors who arrive through Cloudflare.

**Data.** SQLite, in one file in the `data` folder. The tables are created by the files in `server/pb_migrations/`:

| Table | Holds |
|---|---|
| `songs` | `title`, `artist`, `key`, `capo`, `tempo`, `body` (the Markdown), `notes` (what the import was unsure of), `checked`, `page` |
| `playlists` | the setlists: `name` and an ordered list of `songs` |
| `comments` | `song`, `user`, `author` (the username, kept if the login is deleted), `text`, `created`, `edited` |
| `users` | the logins: `username`, `role` (`admin` or `viewer`) and the password, stored only as a hash |

**Web page.** Plain JavaScript in `server/pb_public/`, with no framework and no build step:

| File | Does |
|---|---|
| `app.js` | the screens, setlists, comments, people, fitting songs to the screen |
| `store.js` | talks to the server |
| `import.js` | reads text and files into songs |
| `transpose.js` | shows a song in another key, or as the shapes to play with a capo |
| `export.js` | makes the PDF, DOCX, Markdown and HTML files, on the device itself |
| `lib/` | [markdown-it](https://github.com/markdown-it/markdown-it), our fork of [markdown-it-chords](https://github.com/dnotes/markdown-it-chords), [jsPDF](https://github.com/parallax/jsPDF) and the Barlow typeface |

**Desktop app.** [Electron](https://www.electronjs.org), in `desktop/`. `main.js` keeps the window on your server and opens any other link in your own browser. The songbook page gets no access to the computer.

**Changing it.** The app's name is at the top of `app.js`, in `index.html`, in `manifest.json` and in `desktop/`; the icon is drawn by `tools/icon/`; the colors are at the top of `style.css`.

## Your songs stay yours

Songs live in the database on your server and never belong in this repository. Most lyrics are under copyright, so share them only as the law where you live allows.

## What it is for

Setlist Seisiún began as a way for my band to get its songs out of Word/PDFs and onto the iPads we use when we play. It is free and simple, and meant to stay that way. If it helps anyone, that's awesome.

It is shared without songs, which is the safest way to do it. Bring your own and keep them on your own server.

## Use of AI-Assisted Development

Setlist Seisiún is developed with AI. Drafts of code, testing, pictures and documentation have been produced and iterated with AI support, then reviewed, tested, and adjusted by the maintainer. Just like with any software - review it yourself, test it yourself, and submit any issues you find (if you want). Feel free to fork, use, and modify it how you see fit.

## Contributing

Small changes that keep it simple are the most welcome. The web page has no build step and no framework. [CONTRIBUTING.md](CONTRIBUTING.md) explains the files, how to run the tests, and how releases are made.

Please never add songs to an issue, a pull request or the tests, unless the words are in the public domain.

## License

MIT, see `LICENSE`. The parts it bundles are listed with their licenses in `THIRD-PARTY-NOTICES.txt`.
