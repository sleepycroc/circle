# Configuration

Circle reads its configuration from environment variables at startup.
Unset variables take their defaults. If any value is invalid, the server prints every problem and exits with status 1.

| Variable               | Default                                      | Example     | Meaning                                                                                                                   |
| ---------------------- | -------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| `HOST`                 | `0.0.0.0`                                    | `127.0.0.1` | Interface to listen on. `0.0.0.0` means every IPv4 interface.                                                             |
| `PORT`                 | `8080`                                       | `3000`      | TCP port, `0` to `65535`. `0` lets the OS pick a free port.                                                               |
| `CIRCLE_ROOM_CAPACITY` | `10`                                         | `6`         | Most people one room holds at once. A whole number of at least 1.                                                         |
| `CIRCLE_ICE_SERVERS`   | `[{"urls":"stun:stun.cloudflare.com:3478"}]` | see below   | JSON array of [`RTCIceServer`](https://developer.mozilla.org/en-US/docs/Web/API/RTCIceServer) objects handed to browsers. |

Example:

```sh
HOST=127.0.0.1 PORT=3000 CIRCLE_ROOM_CAPACITY=6 bun run start
```

The same variables work with the executable: `PORT=3000 ./dist/circle`.

Bind to `127.0.0.1` when a reverse proxy on the same machine is the only thing that should reach Circle.

## STUN and TURN

Browsers use ICE servers to find a network path to each other.

- **STUN** tells a browser its public address. It's enough when at least one side can accept a direct connection.
- **TURN** relays the encrypted media when no direct path exists, for example behind strict NATs or corporate firewalls.

Each entry has `urls` (a string or an array of strings) and, for TURN, optional `username` and `credential`.

STUN only (the default, written out):

```sh
CIRCLE_ICE_SERVERS='[{"urls":"stun:stun.cloudflare.com:3478"}]'
```

STUN plus a TURN server:

```sh
CIRCLE_ICE_SERVERS='[
  {"urls":"stun:stun.cloudflare.com:3478"},
  {"urls":["turn:turn.example.com:3478?transport=udp","turns:turn.example.com:5349"],
   "username":"circle","credential":"secret"}
]'
```

Setting `CIRCLE_ICE_SERVERS` replaces the default list, so include a STUN server if you still want one.

> [!WARNING]
> Every browser receives `CIRCLE_ICE_SERVERS` as is, including `username` and `credential`,
> from the public `GET /api/config` endpoint. Anyone who can reach the server can read them.
> Use short-lived or restricted TURN credentials (for example, time-limited credentials from your TURN provider,
> or a TURN account limited to relaying), never a password that matters elsewhere.

## HTTP endpoints

| Path                | Response                                                             |
| ------------------- | -------------------------------------------------------------------- |
| `/`, `/r/<room id>` | The web app                                                          |
| `GET /healthz`      | `ok`, for health checks                                              |
| `GET /api/config`   | `{"iceServers": [...]}`                                              |
| `/ws`               | WebSocket signaling ([protocol](architecture.md#signaling-protocol)) |
