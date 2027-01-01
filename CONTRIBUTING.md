# Contributing

Setlist Seisiún aims to be free and simple, so small changes are the most welcome. Before a large one, please open an issue to talk about it.

**No songs, please.** Never add lyrics or song sheets to a pull request, an issue or the tests, unless the words are in the public domain. The song sheets in `test/` are made up from public domain words, and `demo/` holds three public domain songs.

## Files

| Path | What it holds |
|---|---|
| `server/main.go` | The server: PocketBase, the first admin login, loading songs from a file |
| `server/pb_migrations/` | The tables, and the rules about who may change what |
| `server/pb_public/` | The web page. "How it is built" in the README lists its files |
| `desktop/` | The desktop app, a window onto somebody's server |
| `demo/` | Three songs to try the import with |
| `test/` | The tests |
| `tools/` | Makes the icons, the test songs, the license notices, and a preview that needs no server |

## Run it from the source

You need [Go](https://go.dev) 1.27 or newer.

```sh
cd server
go build -o songbook .
ADMIN_PASSWORD='choose-one' ./songbook setup
./songbook serve --http 127.0.0.1:8091
```

Then open `http://localhost:8091`. A change to the web page shows when you reload it.

## Run the tests

The browser tests need [Node.js](https://nodejs.org) 22 or newer and Playwright.

```sh
node test/import.js      # reading songs from text
node test/export.js      # making PDF, Word and Markdown files

npm install --prefix tools-ci --no-save playwright
(cd tools-ci && npx playwright install chromium)
export PW="$PWD/tools-ci/node_modules/playwright"
export CH=$(node -p "require(process.env.PW).chromium.executablePath()")
test/run.sh ui.js        # one browser test on a fresh server; also ui2 to ui7, and fit
```

`desktop/test.js` runs a built desktop app against a server. The release workflow shows how.

## Releases

`.github/workflows/release.yaml` runs the tests, then builds each package in a job of its own:

| Package | File |
|---|---|
| Docker, Intel or AMD | `setlist-seisiun-docker-amd64.zip` |
| Docker, ARM (Raspberry Pi 4 or 5) | `setlist-seisiun-docker-arm64.zip` |
| macOS, Apple silicon | `setlist-seisiun-mac-arm64.zip` |
| macOS, Intel | `setlist-seisiun-mac-x64.zip` |
| Windows | `setlist-seisiun-win-x64.exe` |
| Linux AppImage | `setlist-seisiun-linux-x86_64.AppImage` |
| Linux deb | `setlist-seisiun-linux-amd64.deb` |

To make a release:
1. Set the version in `desktop/package.json` and `compose.yaml`, and describe it in `CHANGELOG.md`.
2. Push a tag that matches it, such as `v1.4.0`.
3. The workflow drafts a GitHub release with every package. Look it over, then publish it.

To build the packages without a release, choose **Run workflow** on the Actions page.
