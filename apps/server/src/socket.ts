import { encodeMessage, MAX_MESSAGE_BYTES } from "@circle/protocol";
import type { Connection, RoomRegistry } from "@circle/room";
import type { ServerWebSocket, WebSocketHandler } from "bun";

/** WebSocket close code (RFC 6455 unsupported data) for a binary frame: the protocol is text only. */
export const UNSUPPORTED_DATA_CLOSE_CODE = 1003;

/** Seconds a socket may stay silent before it is closed; Bun pings it shortly before then. */
const IDLE_TIMEOUT_SECONDS = 60;

/**
 * The room-facing side of one socket. `send` never throws: Bun drops a message for a socket that
 * is closing or closed (`send` returns 0), which the room treats as a peer already gone, so a
 * broadcast always reaches every other peer.
 */
function socketConnection(socket: ServerWebSocket): Connection {
  return {
    send: (message) => {
      socket.send(encodeMessage(message));
    },
    close: (code, reason) => {
      socket.close(code, reason);
    },
  };
}

/**
 * Adapts Bun WebSockets to `registry`: text frames go to `handleMessage`, binary frames close the
 * socket with `UNSUPPORTED_DATA_CLOSE_CODE`, and every close, including one the room requested,
 * reaches `handleClose`.
 */
export function createSocketHandler(registry: RoomRegistry): WebSocketHandler<undefined> {
  const connections = new WeakMap<ServerWebSocket, Connection>();
  const connectionOf = (socket: ServerWebSocket): Connection => {
    const existing = connections.get(socket);
    if (existing !== undefined) return existing;
    const connection = socketConnection(socket);
    connections.set(socket, connection);
    return connection;
  };
  return {
    maxPayloadLength: MAX_MESSAGE_BYTES,
    idleTimeout: IDLE_TIMEOUT_SECONDS,
    sendPings: true,
    open: (socket) => {
      connectionOf(socket);
    },
    message: (socket, message) => {
      if (typeof message !== "string") {
        socket.close(UNSUPPORTED_DATA_CLOSE_CODE, "Binary frames are not supported.");
        return;
      }
      registry.handleMessage(connectionOf(socket), message);
    },
    close: (socket) => {
      registry.handleClose(connectionOf(socket));
      connections.delete(socket);
    },
  };
}
