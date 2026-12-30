# Morse School on Unraid

Morse School uses one container and one named volume. No sign-in is required. Keep it on a trusted LAN or use an authenticated private network for remote access. Do not forward its port to the public internet.

## Before the first release

Build from a checkout of the branch you want to test. This works before the GHCR image exists. On a host with Docker, Compose v2 and Git, run the following from the repository root.

```sh
version=$(awk -F'"' '/^version = /{print $2}' pyproject.toml)
docker build --build-arg APP_VERSION="$version" -t ghcr.io/adambowles/morse-school:local .
MORSE_SCHOOL_IMAGE_TAG=local docker compose up -d --pull never
curl -fsS http://127.0.0.1:3092/api/health
```

For phone access, set `BIND_IP` to your server’s LAN IP before starting and use that IP instead of 127.0.0.1 for the health check. If keeping the local image, set `MORSE_SCHOOL_IMAGE_TAG=local` in the stack environment and avoid pulling until you switch to a published tag.

## Compose Manager after publication

1. Add a stack named `morse-school`. Paste [compose.yaml](../compose.yaml) into the Compose editor.
2. In the stack’s environment editor, copy [.env.example](../.env.example). Set `BIND_IP` to the server’s trusted LAN address. Use the same stack name on upgrades to retain the volume.
3. Choose a published version without the leading v, or use `latest`. If GHCR package visibility is private, authenticate the Docker host with a token limited to package reads. Keep the token out of Compose and Git.
4. Pull and start the stack. Visit `http://SERVER-LAN-IP:3092`. Check `/api/health` for the running version and database status. Play K and M, finish a lesson and open Progress on your other device.

| Setting | Default | Purpose |
| --- | --- | --- |
| BIND_IP | 127.0.0.1 | Host interface to expose. Loopback allows access from this machine only. |
| WEB_PORT | 3092 | Host port mapped to container port 3000. |
| MORSE_SCHOOL_IMAGE_TAG | latest | GHCR image tag. Pin a full release for repeatable installs. |
| SCHOOL_TIMEZONE | Europe/London | IANA time zone for daily rollover. Previous results keep their recorded dates. |

Compose runs the process as the image’s non-root node user. The SQLite database is at `/data/school.sqlite`. The named volume handles permissions automatically. If substituting an Unraid appdata bind mount, use a local filesystem supporting SQLite locking and grant UID 1000 write access only to that directory.

## Offline access

Offline launch uses a service worker. Browsers require a secure address for it. The ordinary HTTP LAN address still works for online use. The localhost exception only helps on the machine running the browser.

1. Give the app its own private HTTPS hostname with a certificate trusted by the phone. Use your existing reverse proxy to forward the whole site at `/` to the app’s HTTP port. Keep access restricted to your LAN or private network. No new Compose variables or accounts are needed.
2. Check that `/sw.js` serves JavaScript, that `/api/health` returns the expected version and that your proxy respects `Cache-Control`. Keep the same HTTPS address for future visits. Browser storage is separate for different hosts, schemes and ports.
3. Finish syncing any work at the previous address first. On iPhone, [add the HTTPS site to the Home Screen](https://support.apple.com/en-gb/guide/iphone/iphea86e5236/ios) and open the icon while connected. Check **Settings → Progress data** for **Ready for offline practice**.
4. Try a cold launch in flight mode, complete a drill, then reconnect to your private network and reopen the app. The pending count should clear and the result should appear on a second device. Use **Retry** if needed.

The service worker caches the app files. IndexedDB holds the last confirmed profile, changed settings and unsynced attempts. Keep the app open for automatic sync on reconnection. The app also retries on return to the foreground and every 30 seconds while visible. Browser storage can be cleared or evicted. Backups of the server volume only cover synced data.

## Updates and recovery

Stop the stack and back up the entire `/data` volume before an upgrade. Include any SQLite journal files. The settings export is for inspecting your records, not a database restore. For the default stack, use these commands from the Compose directory to make a dated backup in the current directory.

```sh
docker compose stop
docker compose cp app:/data "./morse-school-backup-$(date +%Y%m%d-%H%M%S)"
docker compose start
```

To upgrade, set the desired tag, pull and recreate the service. Keep the volume. Avoid `docker compose down -v` as it removes the database. To restore, stop the app, retain the existing data separately and restore the whole backed-up directory into an empty writable volume with its original ownership. Start the matching image version and check health and history.

If the app cannot write data, check the volume permissions and available disk space. If a session cannot save, keep the original tab open and use **Retry save** after reconnecting. Reloading a browser without local storage may lose an unfinished round. After a server update, open the app online and choose **Reload** when it says a new version is ready. Avoid clearing browser storage while changes are pending.
