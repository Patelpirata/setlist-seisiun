#!/bin/bash
# PORT=8091 lets several run side by side.
# Start a fresh server with the songs, run one browser test file, stop it. Usage: test/run.sh ui3.js
cd "$(dirname "$0")/.."; export PORT=${PORT:-8090}; T=$(mktemp -d); export PREVIEW=${PREVIEW:-$T/preview}
[ -e "$PREVIEW" ] || python3 tools/build_preview.py "$PREVIEW" >/dev/null; cd server
ADMIN_PASSWORD=test-admin-1 ./songbook --dir "$T/data" setup "${SONGS:-../test/songs.json}" >/dev/null || exit 1
./songbook --dir "$T/data" serve --http 127.0.0.1:$PORT >/dev/null 2>&1 & S=$!; sleep 1.5
# a login for the band, made the way the page does it
TOKEN=$(curl -s --noproxy 127.0.0.1 -H 'Content-Type: application/json' -d '{"identity":"admin","password":"test-admin-1"}' http://127.0.0.1:$PORT/api/collections/users/auth-with-password | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -sf --noproxy 127.0.0.1 -H "Authorization: $TOKEN" -H 'Content-Type: application/json' -d '{"username":"band","role":"viewer","password":"test-band-12","passwordConfirm":"test-band-12"}' http://127.0.0.1:$PORT/api/collections/users/records >/dev/null || echo "no band login"
export PW=${PW:-$(npm root -g)/playwright} CH=${CH:-$(ls /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1)}
$(command -v timeout >/dev/null && echo timeout 170) node "../test/$1"; R=$?; kill $S; wait $S 2>/dev/null; rm -rf "$T"; exit $R
