# Remote access

Circle works over plain `http://localhost` on the machine that runs it.
For anyone else to join, their browser has to load Circle over HTTPS.

## Why HTTPS is required

Browsers only expose the microphone (`getUserMedia`) in a
[secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts):
a page served over `https://`, or from `localhost`.
On `http://192.168.1.20:8080` the browser refuses microphone access, and Circle shows "Microphone needs a secure page".

Circle itself serves plain HTTP. Put something in front of it that provides HTTPS.
Whatever you pick has to forward WebSocket upgrades on `/ws`, since that's how browsers reach the signaling server.

The options below are examples. Circle doesn't depend on any of them, and their commands can change,
so check each tool's official docs.

## Reverse proxy with automatic HTTPS

Use this when you have a server with a public IP and a domain name pointing at it.
[Caddy](https://caddyserver.com/docs/) gets and renews certificates automatically and proxies WebSockets without extra settings.

Run Circle on the loopback interface so only the proxy can reach it:

```sh
HOST=127.0.0.1 PORT=8080 ./dist/circle
```

Example `Caddyfile`:

```text
circle.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

Then start Caddy (`caddy run` in the directory with the `Caddyfile`) and open `https://circle.example.com`.
Ports 80 and 443 must be reachable for Caddy to get a certificate.
See [Caddy's reverse proxy docs](https://caddyserver.com/docs/quick-starts/reverse-proxy) and
[automatic HTTPS](https://caddyserver.com/docs/automatic-https).

With nginx or another proxy, forward the `Upgrade` and `Connection` headers for `/ws`.

## Private network: Tailscale Serve

Use this when everyone in your circle is on your [Tailscale](https://tailscale.com/kb/) network (tailnet).
[Tailscale Serve](https://tailscale.com/kb/1312/serve) gives the machine an HTTPS address that only the tailnet can reach.

Example, with Circle running on port 8080:

```sh
tailscale serve 8080
```

Tailscale prints an `https://<machine>.<tailnet>.ts.net` address to share. HTTPS certificates must be enabled for the tailnet.

## Quick tunnel: cloudflared

Use this to try Circle with people outside your network without a domain or a server.
A [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)
needs no Cloudflare account and gives a random `https://*.trycloudflare.com` address.

Example, with Circle running on port 8080:

```sh
cloudflared tunnel --url http://localhost:8080
```

Quick tunnels are meant for testing: the address changes every time, and Cloudflare documents usage limits.

## Audio across networks may need TURN

HTTPS gets people into the room, but audio flows directly between browsers, not through the proxy or tunnel.
When two people are behind strict NATs or firewalls, the direct connection can fail: they see each other in the room but hear nothing.
A TURN server fixes this by relaying the encrypted media. See [STUN and TURN](../configuration.md#stun-and-turn).
