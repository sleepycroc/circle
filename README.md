# Circle

Private, invite-only P2P voice calls and meetings for your own circle.

## Quick start

### Docker

```sh
docker build -t circle .
docker run -d --init --name circle --restart unless-stopped -p 8080:8080 circle
```

Open <http://localhost:8080>. Configuration, Compose, upgrades, and HTTPS with a reverse proxy:
[docs/deployment/docker.md](docs/deployment/docker.md).

## Development

Requires [Bun](https://bun.com).

```sh
bun install
bun run check   # lint, format check, typecheck, tests
bun run fmt     # format files
```

Git conventions: [docs/contributing/git](docs/contributing/git/)
