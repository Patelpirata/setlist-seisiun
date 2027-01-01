#!/bin/sh
# Container start: own the data folder, make the first admin login, load data/songs.json if there is one, then serve.
set -e
mkdir -p /data
[ "$(id -u)" != 0 ] || chown -R "${PUID:-1000}:${PGID:-1000}" /data
as="./songbook run-as ${PUID:-1000}:${PGID:-1000}"
$as ./songbook --dir /data setup
# A songs.json put in the data folder is loaded once, then renamed. Songs whose title is already there are skipped.
if [ -f /data/songs.json ]; then
  if $as ./songbook --dir /data setup /data/songs.json; then mv /data/songs.json /data/songs.loaded.json
  else echo "songs.json could not be loaded; the reason is in the line above. Starting without it."; fi
fi
exec $as ./songbook --dir /data serve --http 0.0.0.0:8090
