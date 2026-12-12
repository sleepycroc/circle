import type { ServerMessage } from "@circle/protocol";

/** WebSocket close code (RFC 6455 policy violation) the room uses when it ends a connection. */
export const POLICY_VIOLATION_CLOSE_CODE = 1008;

/**
 * One client transport as the room sees it.
 * Adapters implement it, serialize each message with `encodeMessage`, and call
 * `RoomRegistry.handleClose` once the transport has closed, including after a close the room asked for.
 */
export interface Connection {
  /** Sends one server message to this client. */
  send(message: ServerMessage): void;
  /** Closes the transport with a WebSocket close code and a short reason. */
  close(code: number, reason: string): void;
}
