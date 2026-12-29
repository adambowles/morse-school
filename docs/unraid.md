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

## Updates and recovery

Stop the stack and back up the entire `/data` volume before an upgrade. Include any SQLite journal files. The settings export is for inspecting your records, not a database restore. For the default stack, use these commands from the Compose directory to make a dated backup in the current directory.

```sh
docker compose stop
docker compose cp app:/data "./morse-school-backup-$(date +%Y%m%d-%H%M%S)"
docker compose start
```

To upgrade, set the desired tag, pull and recreate the service. Keep the volume. Avoid `docker compose down -v` as it removes the database. To restore, stop the app, retain the existing data separately and restore the whole backed-up directory into an empty writable volume with its original ownership. Start the matching image version and check health and history.

If the app cannot write data, check the volume permissions and available disk space. If a session cannot save, keep the original tab open and use **Retry save** after reconnecting. Reloading a browser without local storage may lose an unfinished round.
