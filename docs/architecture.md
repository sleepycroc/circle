# Architecture

Circle is a signaling server plus a browser app. The server introduces peers to each other;
audio and chat then flow directly between browsers.

## Components

| Package             | Role                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `packages/protocol` | Message types, zod schemas, and parsers for signaling, chat, ids, and `/api/config`. Shared by both sides.   |
| `packages/room`     | `RoomRegistry`: room membership, capacity, and relaying signals. No I/O and no runtime APIs.                 |
| `apps/server`       | Bun adapter: reads config, serves the web app and HTTP endpoints, and connects WebSockets to `RoomRegistry`. |
| `packages/client`   | Browser call engine: `CallSession`, the WebSocket transport, and one `PeerLink` per remote peer.             |
| `apps/web`          | The UI: home, pre-join, room, and notice screens on top of `CallSession`.                                    |

## Data flow

```text
 browser A                    server                     browser B
 apps/web                     apps/server                apps/web
 packages/client              packages/room              packages/client
     |  GET /api/config  -------->|                          |
     |  WebSocket /ws: join ------>|<------ join: WebSocket /ws
     |<----- welcome, peer-joined -|- peer-joined, welcome -->|
     |  signal (offer, ICE) ------>|------ signal ----------->|
     |<----- signal --------------|<------ signal (answer) ---|
     |                                                        |
     |<========= audio (DTLS-SRTP) + chat (data channel) ====>|
```

1. The page loads `GET /api/config` to get the ICE servers.
2. It asks for the microphone, opens a WebSocket to `/ws`, and sends `join`.
3. The server answers with `welcome` and tells everyone else with `peer-joined`.
4. Each pair of browsers exchanges WebRTC offers, answers, and ICE candidates as `signal` messages, which the server relays unchanged.
5. Once connected, audio and chat go peer to peer. The server never sees them.

## Signaling protocol

JSON text frames over a WebSocket, protocol version `1`, at most 64 KiB per message. Binary frames close the socket with code 1003.

### Client to server

| Message  | Fields              | Meaning                                                                                  |
| -------- | ------------------- | ---------------------------------------------------------------------------------------- |
| `join`   | `v`, `room`, `name` | Join `room` (22-character base64url id) as `name` (1 to 32 characters). `v` must be `1`. |
| `signal` | `to`, `data`        | Relay `data` to the peer `to` in the same room.                                          |
| `leave`  |                     | Leave the room; the socket stays open.                                                   |

### Server to client

| Message       | Fields               | Meaning                                                                            |
| ------------- | -------------------- | ---------------------------------------------------------------------------------- |
| `welcome`     | `v`, `self`, `peers` | Joined. `self` is your `{ id, name }`; `peers` are the people already in the room. |
| `peer-joined` | `peer`               | Someone joined.                                                                    |
| `peer-left`   | `id`                 | Someone left or disconnected.                                                      |
| `signal`      | `from`, `data`       | A relayed negotiation payload.                                                     |
| `error`       | `code`, `message`    | A request failed.                                                                  |

`data` is either `{ "kind": "description", "description": { "type", "sdp" } }` or
`{ "kind": "candidate", "candidate": { ... } | null }`, where `null` marks the end of candidates.

### Error codes

| Code               | When                                                                                       | Connection    |
| ------------------ | ------------------------------------------------------------------------------------------ | ------------- |
| `bad-message`      | Malformed or unexpected message, invalid name, joining twice, or signaling an unknown peer | Stays open    |
| `bad-room`         | `join` with a malformed room id                                                            | Stays open    |
| `room-full`        | The room already holds `CIRCLE_ROOM_CAPACITY` people                                       | Closed (1008) |
| `not-joined`       | `signal` or `leave` before joining                                                         | Stays open    |
| `version-mismatch` | `join` with a protocol version other than `1`                                              | Closed (1008) |

Rooms aren't created explicitly: the first `join` with a new id creates the room, and it disappears when the last person leaves.

## Mesh and perfect negotiation

Every participant keeps one `RTCPeerConnection` per other participant (a full mesh).
Each connection carries the local audio track and a pre-negotiated `chat` data channel (id 0), so chat needs no extra signaling.

Connections follow the [perfect negotiation](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation) pattern.
Both sides may send an offer whenever negotiation is needed. In each pair, the peer with the lower id is polite:
when offers collide, it rolls back and accepts the other side's offer, while the impolite peer ignores the incoming one.
This keeps the server out of negotiation; it only forwards `signal` messages.

A mesh means each person uploads one audio stream per other person, which is why rooms default to 10 people.

## Runtime-agnostic room logic

`packages/room` knows nothing about Bun, sockets, or HTTP. It sees each client as a `Connection`:

```ts
interface Connection {
  send(message: ServerMessage): void;
  close(code: number, reason: string): void;
}
```

An adapter owns the transport and drives a `RoomRegistry`:

1. Create one `RoomRegistry({ capacity })`.
2. For each client, make a `Connection` whose `send` writes `encodeMessage(message)` to the transport,
   and whose `close` closes it. `send` must not throw for a client that's already gone.
3. Pass every incoming text frame to `registry.handleMessage(connection, text)`. Parsing and validation happen inside.
4. When the transport closes, for any reason, call `registry.handleClose(connection)` once.

`apps/server/src/socket.ts` is the Bun version of this in about 70 lines.
Another runtime, such as a Node.js `ws` server, Deno, or a serverless WebSocket platform, plugs in the same way.
State lives in memory in one `RoomRegistry`, so every member of a room must reach the same instance.
On a platform that spreads connections across many instances, route each room to a single instance
(for example, one stateful object per room id).
