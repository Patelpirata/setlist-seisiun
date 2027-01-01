# Run Setlist Seisiún at home with Docker

The image is ready made, and Docker downloads it from GitHub's registry at the first start. It runs on 64-bit Intel or AMD machines and on ARM, such as a Raspberry Pi 4 or 5 with a 64-bit system. It takes about 45 MB of disk and used about 13 MB of memory in testing (it is capped at 320 MB).

1. On the Docker machine, make a folder, for example `/opt/seisiun`, and open a terminal there.
2. Get the two files it needs:
   ```sh
   curl -fLO https://raw.githubusercontent.com/Patelpirata/setlist-seisiun/main/compose.yaml
   curl -fL https://raw.githubusercontent.com/Patelpirata/setlist-seisiun/main/.env.example -o .env
   ```
3. Open `.env` and choose a password of at least 8 characters for the first admin.
4. If you have a `songs.json` file of your own songs, make a folder named `data` here and put the file in it. Without one, the songbook starts empty.
5. Start it: `docker compose up -d`
6. Open `http://<address of the Docker machine>:8091` and sign in.
   The username is `admin`, with the password from `.env`.
7. Add your bandmates: the gear, then **Users and logins**, then **Add user**. The app shows the address, username and password to pass on.

**Without internet access on that machine:** download the package for it from the [releases page](https://github.com/Patelpirata/setlist-seisiun/releases), `amd64` for Intel or AMD and `arm64` for ARM. Unpack it there in place of steps 1 and 2, then run `docker load -i setlist-seisiun-image.tar.gz` and `cp .env.example .env`. Docker then uses the loaded image and downloads nothing.

If it doesn't start, `docker logs seisiun` says why. If port 8091 is taken, change PORT in `.env`.

## On each device

- **iPad or iPhone:** open the address in Safari, tap Share, then **Add to Home Screen**. Open it from the new icon and sign in once. To keep the screen on while you play, set Settings, Display & Brightness, Auto-Lock to Never. To export, use Safari.
- **Android, or any computer:** open the address in a browser. In Chrome on Android, the menu has **Add to Home screen**.

## Everyday care

- **Your data** is in the `data` folder beside `compose.yaml`, outside the container. A `songs.json` put there is loaded at the next start, once, and then renamed. Songs whose title is already in the songbook are skipped.
- **Back up:** `docker compose stop`, copy the `data` folder, `docker compose start`.
- **Passwords:** everyone changes their own under the gear, and an admin can give anybody a new one there.
- **If the only admin forgets their password:** `docker exec seisiun ./songbook --dir /data password admin 'a-new-password'`, with their username in place of `admin`.
- **Upgrade:** back up, put the new `compose.yaml` in place, then `docker compose up -d`. Without internet access, load the new image first.
- **Upgrading from 1.2 or older:** the shared `band` login keeps working and appears under Users, where you can delete it once everyone has their own. Notes on songs become comments. `BAND_PASSWORD` in `.env` is no longer used, and `ADMIN_PASSWORD` no longer changes an existing password.
