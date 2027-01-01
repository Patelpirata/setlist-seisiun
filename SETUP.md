# Run Setlist Seisiún at home with Docker

For a 64-bit Intel or AMD machine. The image is ready made: nothing is downloaded or built. It takes about 45 MB of disk and used about 13 MB of memory in testing (it is capped at 320 MB).

1. Copy this folder to the Docker machine, for example to `/opt/seisiun`, and open a terminal there.
2. Load the image: `docker load -i setlist-seisiun-image.tar.gz`
3. Make the settings file: `cp .env.example .env`. Open `.env` and choose a password of at least 8 characters for the first admin.
4. If you have a `songs.json` file of your own songs, make a folder named `data` here and put the file in it. Without one, the songbook starts empty.
5. Start it: `docker compose up -d`
6. Open `http://<address of the Docker machine>:8091` and sign in.
   The username is `admin`, with the password from `.env`.
7. Add your bandmates: the gear, then **People and logins**, then **Add person**. The app shows the address, username and password to pass on.

If it doesn't start, `docker logs seisiun` says why. If port 8091 is taken, change PORT in `.env`.

## On each device

- **iPad or iPhone:** open the address in Safari, tap Share, then **Add to Home Screen**. Open it from the new icon and sign in once. To keep the screen on while you play, set Settings, Display & Brightness, Auto-Lock to Never. To export, use Safari.
- **Linux:** install the `.deb` with `sudo apt install ./setlist-seisiun-linux-amd64.deb`, or make the `.AppImage` executable and open it.
- **Windows 10 or 11:** run the `.exe`. If Windows says it protected your PC, choose More info, then Run anyway.
- **macOS 13 or newer:** unzip, and move the app to Applications. Use `arm64` for Apple silicon (M1 and later) and `x64` for Intel. The first time, macOS refuses to open it: go to System Settings, Privacy & Security, and choose Open Anyway. If it asks to find devices on your local network, allow it.

The desktop apps ask for the server's address the first time, for example `192.168.1.20:8091`. To change it later, use Change Server in the menu.

## Everyday care

- **Your data** is in the `data` folder beside `compose.yaml`, outside the container. A `songs.json` put there is loaded at the next start, once, and then renamed. Songs whose title is already in the songbook are skipped.
- **Back up:** `docker compose stop`, copy the `data` folder, `docker compose start`.
- **Passwords:** everyone changes their own under the gear, and an admin can give anybody a new one there.
- **If the only admin forgets their password:** `docker exec seisiun ./songbook --dir /data password admin 'a-new-password'`, with their username in place of `admin`.
- **Upgrade:** back up, load the new image, put the new `compose.yaml` in place, then `docker compose up -d`.
- **Upgrading from 1.2 or older:** the shared `band` login keeps working and appears under People, where you can delete it once everyone has their own. Notes on songs become comments. `BAND_PASSWORD` in `.env` is no longer used, and `ADMIN_PASSWORD` no longer changes an existing password.
