# Circle

Private voice calls and meetings for your own circle of people.
You run the server yourself, create a room, and share its link. There are no accounts.

## Features

- **Voice rooms by link.** Create a room and share its link; anyone who opens it can join (v1).
- **Peer-to-peer audio.** Voice flows directly between browsers in a WebRTC mesh, encrypted with DTLS-SRTP.
- **In-room chat.** Text messages travel peer to peer over WebRTC data channels.
- **Self-hosted.** One small Bun server, or a single executable with the web app built in.
- **No accounts.** Pick a display name when you join; nothing is stored on the server.

Rooms hold up to 10 people by default, which suits a mesh where everyone sends audio to everyone.

## Quick start

### Download a release

Each [release](https://github.com/sleepycroc/circle/releases) has a single executable per platform,
with the server and the web app built in, and a `SHA256SUMS` file:

| Platform              | File                               |
| --------------------- | ---------------------------------- |
| Linux x64             | `circle-<version>-linux-x64`       |
| Linux arm64           | `circle-<version>-linux-arm64`     |
| macOS (Apple silicon) | `circle-<version>-darwin-arm64`    |
| macOS (Intel)         | `circle-<version>-darwin-x64`      |
| Windows x64           | `circle-<version>-windows-x64.exe` |

```sh
sha256sum --check --ignore-missing SHA256SUMS   # optional; on macOS: shasum -a 256 --check --ignore-missing SHA256SUMS
chmod +x circle-1.0.0-linux-x64
./circle-1.0.0-linux-x64
```

The executables are not signed. On macOS, Gatekeeper blocks a downloaded executable until you remove the quarantine flag:

```sh
xattr -d com.apple.quarantine circle-1.0.0-darwin-arm64
```

### From source

Requires [Bun](https://bun.com) 1.4.2.

```sh
bun install
bun run start
```

Open <http://localhost:8080>, create a room, and share the link.
The startup banner also lists the addresses other devices on your network can use.

### Single executable

```sh
bun run build:binary
./dist/circle
```

`dist/circle` contains the server and the web app; copy it to any machine with the same OS and CPU architecture and run it.

### Docker

Each release publishes an image for `linux/amd64` and `linux/arm64`:

```sh
docker run -d --name circle --restart unless-stopped -p 8080:8080 ghcr.io/sleepycroc/circle:latest
```

Or build it from a clone:

```sh
docker build -t circle .
docker run -d --init --name circle --restart unless-stopped -p 8080:8080 circle
```

Open <http://localhost:8080>. Configuration, Compose, upgrades, and HTTPS with a reverse proxy:
[docs/deployment/docker.md](docs/deployment/docker.md).

### Next steps

- [Getting started](docs/getting-started.md): a walkthrough, LAN use, and troubleshooting.
- [Configuration](docs/configuration.md): environment variables, STUN and TURN servers.
- [Remote access](docs/deployment/remote-access.md): HTTPS, reverse proxies, private networks, tunnels.
- [Docker](docs/deployment/docker.md): running Circle in a container.
- [Architecture](docs/architecture.md): how the pieces fit together.

## Security in v1

- **Anyone holding a room link can join.** There are no accounts or invitations yet.
- Room links contain an unguessable 128-bit random id, so a room can't be found by guessing.
- Share links privately, the way you'd share a door code. Anyone who gets a copy can join.
- Voice is peer to peer and encrypted by WebRTC (DTLS-SRTP).
- The server only relays signaling (the messages browsers exchange to set up a call).
  It never sees audio or chat.

## Roadmap

- **v2:** rooms that only invited members can join.
- **v3:** ring people when the app is closed, and mobile and desktop apps.

## Development

```sh
bun install
bun run start          # run the server with the web app
bun run check          # lint, format check, typecheck, tests
bun run fmt            # format files
bun run build:binary   # build dist/circle
bun run build:release 1.0.0   # build the release executables and SHA256SUMS into dist/
```

### Project layout

| Path                | What it is                                                                      |
| ------------------- | ------------------------------------------------------------------------------- |
| `apps/server`       | Bun HTTP and WebSocket server: serves the web app, `/api/config`, and signaling |
| `apps/web`          | Browser UI (see [apps/web/DESIGN.md](apps/web/DESIGN.md))                       |
| `packages/protocol` | Message schemas, ids, and parsers shared by server and client                   |
| `packages/room`     | Runtime-agnostic room logic: membership, capacity, signal relay                 |
| `packages/client`   | Browser call engine: signaling transport and the WebRTC mesh                    |

Agent guide: [AGENTS.md](AGENTS.md).
Git conventions: [docs/contributing/git](docs/contributing/git/)

## License

[MIT](LICENSE)
