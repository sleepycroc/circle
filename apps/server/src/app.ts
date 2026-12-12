import type { ClientConfig } from "@circle/protocol";
import { RoomRegistry } from "@circle/room";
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

/**
 * Starts the signaling server: `GET /healthz`, `GET /api/config`, the WebSocket endpoint `/ws`,
 * and 404 for anything else.
 */
export function startServer(config: Config): ServerHandle {
  const registry = new RoomRegistry({ capacity: config.roomCapacity });
  const clientConfig: ClientConfig = { iceServers: config.iceServers };
  const server = Bun.serve({
    hostname: config.host,
    port: config.port,
    routes: {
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
  return {
    url: server.url,
    port: server.port ?? config.port,
    stop: () => server.stop(true),
  };
}
