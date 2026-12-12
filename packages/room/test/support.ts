import { parseDisplayName, PROTOCOL_VERSION } from "@circle/protocol";
import type { DisplayName, PeerId, RoomId, ServerMessage, SignalData } from "@circle/protocol";
import type { Connection, RoomRegistry } from "../src/index.ts";

/** In-memory connection that records what the room sends it and every close request. */
export class FakeConnection implements Connection {
  readonly sent: ServerMessage[] = [];
  readonly closes: { readonly code: number; readonly reason: string }[] = [];

  send(message: ServerMessage): void {
    this.sent.push(message);
  }

  close(code: number, reason: string): void {
    this.closes.push({ code, reason });
  }

  /** Returns the messages received so far and forgets them. */
  take(): ServerMessage[] {
    return this.sent.splice(0);
  }
}

export function displayName(text: string): DisplayName {
  const parsed = parseDisplayName(text);
  if (parsed === undefined) throw new TypeError(`invalid test name: ${text}`);
  return parsed;
}

const SIGNAL_DATA: SignalData = { kind: "candidate", candidate: null };

export const joinText = (room: string, name: string, v: number = PROTOCOL_VERSION): string =>
  JSON.stringify({ type: "join", v, room, name });

export const signalText = (to: string, data: SignalData = SIGNAL_DATA): string =>
  JSON.stringify({ type: "signal", to, data });

export const LEAVE_TEXT = JSON.stringify({ type: "leave" });

export type Joined = { readonly connection: FakeConnection; readonly id: PeerId };

/** Joins `room` on a fresh connection, returns its assigned id, and clears the welcome. */
export function joinAs(registry: RoomRegistry, room: RoomId, name: string): Joined {
  const connection = new FakeConnection();
  registry.handleMessage(connection, joinText(room, name));
  const [welcome] = connection.take();
  if (welcome?.type !== "welcome") {
    throw new TypeError(`expected a welcome, got ${JSON.stringify(welcome)}`);
  }
  return { connection, id: welcome.self.id };
}

/** Discards every message the given connections received so far. */
export function clearAll(...joined: readonly Joined[]): void {
  for (const { connection } of joined) connection.take();
}
