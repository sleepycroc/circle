# Getting started

## Requirements

- [Bun](https://bun.com) 1.4.2, to run from source or build the executable.
- A current desktop or mobile browser with WebRTC support.
- A microphone.

## Run Circle locally

```sh
bun install
bun run start
```

The server listens on port 8080 on every network interface and prints a banner:

```text
  Circle is running.

  Local:    http://localhost:8080/
  Network:  http://192.168.1.20:8080/
```

Open the `Local` address in your browser. To use another port, set `PORT`, for example `PORT=3000 bun run start`.
All settings are listed in [Configuration](configuration.md).

## Invite others on your network

The banner lists a `Network` address for each LAN interface, plus a QR code for the first one.
Other devices on the same network can open that address and see Circle.

They can't use their microphone over plain `http://`, though.
Browsers only allow microphone access in a [secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts):
a page served over `https://`, or from `localhost` on the same machine.
A phone opening `http://192.168.1.20:8080` gets a "Microphone needs a secure page" notice instead of joining.

To let other devices join, serve Circle over HTTPS. [Remote access](deployment/remote-access.md) covers
a reverse proxy, a private network, and a quick tunnel.

## Using a room

1. **Create.** On the home page, select **Create room**. You land on the room's page at `/r/<room id>`.
2. **Join.** Type your name (up to 32 characters) and select **Join**. The browser asks for the microphone; allow it.
3. **Invite.** Select **Copy link** and send the link privately. Anyone with the link can join.
4. **Mute.** Select **Mute** to stop sending your audio. Select it again to unmute.
5. **Chat.** Type in the chat box to message everyone in the room. Chat goes peer to peer, not through the server,
   and isn't saved; people who join later don't see earlier messages.
6. **Leave.** Select **Leave**. Your microphone turns off and the others see you leave.
   Select **Rejoin** to come back.

A room exists while someone is in it. When the last person leaves, the link still works and opens an empty room.

## Troubleshooting

### The microphone is blocked

- **"Microphone needs a secure page":** the page isn't on `https://` or `localhost`. See [Remote access](deployment/remote-access.md).
- **"Microphone access is blocked":** you or the browser denied the permission. Allow it from the icon in the address bar
  or in the browser's site settings, then select **Try again**.
- **"No microphone found"** or **"Microphone is not responding":** check that a microphone is connected,
  that your OS lets the browser use it, and that no other app holds it.

### I can't hear anyone

If the browser blocked autoplay, the room shows **Click to enable audio**. Select it.

### People join but can't hear each other

Signaling works (everyone sees each other in the list) but the audio connection between two people fails.
This usually means a strict NAT or firewall sits between them, and a STUN server alone can't open a direct path.
Add a TURN server, which relays the encrypted media when a direct path isn't possible.
See [STUN and TURN](configuration.md#stun-and-turn).

### "Can't reach the server" or "Disconnected"

The browser couldn't load `/api/config` or open the WebSocket at `/ws`.
Check that the server is running and, behind a proxy, that the proxy forwards WebSocket upgrades.

### "This room is full"

A room holds 10 people by default. Raise `CIRCLE_ROOM_CAPACITY` (see [Configuration](configuration.md)).
Every person sends audio to every other person, so larger rooms need more upload bandwidth per person.
