import type { ClientConfig } from "@circle/protocol";
import { RoomRegistry } from "@circle/room";
import type { HTMLBundle, Server } from "bun";
import type { Config } from "./config.ts";
import { createSocketHandler } from "./socket.ts";

/** A running server. */
export type ServerHandle = {
  /** Base URL the server listens on. */
  readonly url: URL;
  /** Port actually bound, also when `Config.port` was `0`. */
  readonly port: number;
  /** Stops listening and closes every open connection. */
  stop(): Promise<void>;
};

/** The server could not listen on the configured host and port. */
export class ServerStartError extends Error {
  override readonly name = "ServerStartError";
}

/**
 * Starts the server: the web app at `/` and `/r/:roomId` when `page` is given, `GET /healthz`,
 * `GET /api/config`, the WebSocket endpoint `/ws`, and 404 for anything else.
 * @throws ServerStartError when the port is taken or the host cannot be bound.
 */
export function startServer(config: Config, page?: HTMLBundle): ServerHandle {
  const registry = new RoomRegistry({ capacity: config.roomCapacity });
  const clientConfig: ClientConfig = { iceServers: config.iceServers };
  let server: Server<undefined>;
  try {
    server = Bun.serve({
      hostname: config.host,
      port: config.port,
      // Production serving even under `bun run start`: Bun's development mode rejects a page
      // request whose Host is not localhost, which breaks every reverse proxy and tunnel.
      development: false,
      // Production mode would otherwise share the port with another Circle server, splitting
      // rooms between them; a second server must fail with EADDRINUSE instead.
      reusePort: false,
      routes: {
        "/": page ?? false,
        "/r/:roomId": page ?? false,
        "/healthz": { GET: () => new Response("ok") },
        "/api/config": { GET: () => Response.json(clientConfig) },
        "/ws": (request, bunServer) =>
          bunServer.upgrade(request, { data: undefined })
            ? undefined
            : new Response("Expected a WebSocket upgrade.", { status: 426 }),
      },
      fetch: () => new Response("Not found.", { status: 404 }),
      websocket: createSocketHandler(registry),
    });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EADDRINUSE")) throw error;
    throw new ServerStartError(
      `Could not listen on ${config.host}:${config.port}. The port may be in use, the address may ` +
        `not belong to this machine, or the port may need extra permissions. Set HOST or PORT.`,
      { cause: error },
    );
  }
  return {
    url: server.url,
    port: server.port ?? config.port,
    stop: () => server.stop(true),
  };
}
