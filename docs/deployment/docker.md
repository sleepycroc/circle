# Run Circle with Docker

The image runs the Circle server as a single executable with the web app embedded.
It listens on port 8080, runs as a non-root user (UID 65532), and keeps no data:
rooms live in memory and end when the server stops, so there is nothing to back up or mount.

## Use a published image

Each release publishes `ghcr.io/sleepycroc/circle` for `linux/amd64` and `linux/arm64`,
tagged with the version without the leading `v` (for example `1.0.0`) and `latest` for the newest release:

```sh
docker pull ghcr.io/sleepycroc/circle:latest
docker run -d --name circle --restart unless-stopped -p 8080:8080 ghcr.io/sleepycroc/circle:latest
```

Pin a version tag such as `ghcr.io/sleepycroc/circle:1.0.0` to choose when you upgrade.
The rest of this guide uses an image built from a clone; with a published image,
put its name where the commands say `circle` as the image (the last argument of `docker run`),
and in `compose.yaml` replace `build: .` and `image: circle:latest` with `image: ghcr.io/sleepycroc/circle:latest`.

To upgrade a published image, pull the new tag and replace the container:

```sh
docker pull ghcr.io/sleepycroc/circle:latest
docker rm -f circle
docker run -d --name circle --restart unless-stopped -p 8080:8080 ghcr.io/sleepycroc/circle:latest
```

With Compose: `docker compose pull && docker compose up -d`.

## Build and run

Commands in this section and below run from a clone of this repository.

```sh
docker build -t circle .
docker run -d --name circle --restart unless-stopped -p 8080:8080 circle
```

The server handles `docker stop` (SIGTERM) itself: it closes connections and exits within a second.
`--init` is not needed. You can still add it: Docker's init process also reaps zombie processes,
which Circle does not create, so it changes nothing today.

Open `http://localhost:8080` on the same machine.
Other devices need HTTPS: browsers only allow the microphone on `localhost` and HTTPS pages
([why](remote-access.md#why-https-is-required)),
so put a reverse proxy in front of Circle ([HTTPS](#https-with-a-reverse-proxy)).

Check that it is up:

```sh
curl http://localhost:8080/healthz
docker inspect --format '{{.State.Health.Status}}' circle
docker logs circle
```

`/healthz` answers `ok`.
The image's `HEALTHCHECK` calls it every 30 seconds with the `bun` of the base image
(`oven/bun` distroless, which has no shell or curl), so the status turns `healthy` shortly after start.

## Configure

The server reads these environment variables
(details in [Configuration](../configuration.md)):

| Variable               | Default                | Meaning                                                                                                                                                       |
| ---------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                 | `0.0.0.0`              | Interface to listen on. Keep the default inside a container.                                                                                                  |
| `PORT`                 | `8080`                 | TCP port to listen on.                                                                                                                                        |
| `CIRCLE_ROOM_CAPACITY` | `10`                   | Most people in one room at once.                                                                                                                              |
| `CIRCLE_ICE_SERVERS`   | one public STUN server | JSON array of [`RTCIceServer`](https://developer.mozilla.org/docs/Web/API/RTCIceServer) objects handed to browsers, for example your own STUN or TURN server. |

Pass them with `-e`; when you change `PORT`, publish the same port:

```sh
docker rm -f circle
docker run -d --name circle --restart unless-stopped -p 9000:9000 \
  -e PORT=9000 \
  -e CIRCLE_ROOM_CAPACITY=4 \
  -e 'CIRCLE_ICE_SERVERS=[{"urls":"stun:stun.cloudflare.com:3478"}]' \
  circle
```

An invalid value stops the container at start and `docker logs circle` names the variable.

## Ports

Only the one TCP port (`8080` by default) needs to be published.
It carries the web app, `/healthz`, `/api/config` and the WebSocket signaling endpoint `/ws`.
Voice travels directly between browsers (WebRTC), not through the server.
When people on restrictive networks cannot connect, add a TURN server to `CIRCLE_ICE_SERVERS`
([STUN and TURN](../configuration.md#stun-and-turn)).

## Docker Compose

[`compose.yaml`](../../compose.yaml) builds the image and runs it on port 8080 with `restart: unless-stopped`:

```sh
docker compose up -d --build
docker compose ps
docker compose logs circle
docker compose down
```

Set variables under `environment:` in `compose.yaml` (commented examples are included).

## Upgrade

Pull the new version and rebuild; the container is replaced and rooms in progress end.

```sh
git pull
docker compose up -d --build
```

Without Compose:

```sh
git pull
docker build -t circle .
docker rm -f circle
docker run -d --name circle --restart unless-stopped -p 8080:8080 circle
```

Remove old untagged images afterwards with `docker image prune`.

## HTTPS with a reverse proxy

The optional `caddy` service in `compose.yaml` gets and renews a certificate automatically.
It needs a domain whose DNS points at the host and ports 80 and 443 reachable from the internet,
so it cannot be tried on `localhost`.

1. Create `Caddyfile` next to `compose.yaml`, with your domain:

   ```text
   circle.example.com {
   	reverse_proxy circle:8080
   }
   ```

   `reverse_proxy` passes WebSocket upgrades through as is, so `/ws` needs no extra settings.

2. In `compose.yaml`, uncomment the `caddy` service and the `volumes` section,
   and remove the `ports` of the `circle` service so Circle is reachable only through Caddy.

3. Start both services:

   ```sh
   docker compose up -d --build
   ```

Open `https://circle.example.com`.
Another proxy (nginx, Traefik, a NAS's built-in one) works too when it forwards WebSocket upgrades
(`Upgrade` and `Connection` headers) on `/ws`.
For a private network or a tunnel instead of a public domain, see [Remote access](remote-access.md).
