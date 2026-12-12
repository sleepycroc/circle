import { z } from "zod";
import { displayNameSchema, parseDisplayName, parseRoomId, peerIdSchema } from "./ids.ts";
import type { DisplayName, PeerId, RoomId } from "./ids.ts";
import { parseBoundedJson } from "./json.ts";
import { fail, ok } from "./result.ts";
import type { ParseResult } from "./result.ts";
import { signalDataSchema } from "./signal.ts";
import type { SignalData } from "./signal.ts";

export const PROTOCOL_VERSION = 1;

/** Largest signaling message, in bytes of UTF-8, either side accepts. */
export const MAX_MESSAGE_BYTES = 64 * 1024;

export const ERROR_CODES = [
  "bad-message",
  "bad-room",
  "room-full",
  "not-joined",
  "version-mismatch",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Error codes after which the server closes the connection. */
export const CLOSING_ERROR_CODES: ReadonlySet<ErrorCode> = new Set([
  "room-full",
  "version-mismatch",
]);

export type ClientMessage =
  | {
      readonly type: "join";
      readonly v: typeof PROTOCOL_VERSION;
      readonly room: RoomId;
      readonly name: DisplayName;
    }
  | { readonly type: "signal"; readonly to: PeerId; readonly data: SignalData }
  | { readonly type: "leave" };

export type Peer = { readonly id: PeerId; readonly name: DisplayName };

export type ServerMessage =
  | {
      readonly type: "welcome";
      readonly v: number;
      readonly self: Peer;
      readonly peers: readonly Peer[];
    }
  | { readonly type: "peer-joined"; readonly peer: Peer }
  | { readonly type: "peer-left"; readonly id: PeerId }
  | { readonly type: "signal"; readonly from: PeerId; readonly data: SignalData }
  | { readonly type: "error"; readonly code: ErrorCode; readonly message: string };

const joinVersionSchema = z.object({ type: z.literal("join"), v: z.number() });

const rawClientMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("join"), v: z.number().int(), room: z.string(), name: z.string() }),
  z.object({ type: z.literal("signal"), to: peerIdSchema, data: signalDataSchema }),
  z.object({ type: z.literal("leave") }),
]);

const peerSchema = z.object({ id: peerIdSchema, name: displayNameSchema });

const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("welcome"),
    v: z.number().int(),
    self: peerSchema,
    peers: z.array(peerSchema),
  }),
  z.object({ type: z.literal("peer-joined"), peer: peerSchema }),
  z.object({ type: z.literal("peer-left"), id: peerIdSchema }),
  z.object({ type: z.literal("signal"), from: peerIdSchema, data: signalDataSchema }),
  z.object({ type: z.literal("error"), code: z.enum(ERROR_CODES), message: z.string() }),
]);

/**
 * Parses a message a client sent to the server.
 * A join from another protocol version fails with `version-mismatch` (checked before the rest of
 * its shape), a join whose room id is malformed with `bad-room`, and any other invalid input with
 * `bad-message`.
 */
export function parseClientMessage(
  text: string,
): ParseResult<ClientMessage, "bad-message" | "bad-room" | "version-mismatch"> {
  const json = parseBoundedJson(text, MAX_MESSAGE_BYTES);
  const join = joinVersionSchema.safeParse(json);
  if (join.success && join.data.v !== PROTOCOL_VERSION) return fail("version-mismatch");
  const parsed = rawClientMessageSchema.safeParse(json);
  if (!parsed.success) return fail("bad-message");
  const message = parsed.data;
  switch (message.type) {
    case "join": {
      const room = parseRoomId(message.room);
      if (room === undefined) return fail("bad-room");
      const name = parseDisplayName(message.name);
      if (name === undefined) return fail("bad-message");
      return ok({ type: "join", v: PROTOCOL_VERSION, room, name });
    }
    case "signal":
      return ok({ type: "signal", to: message.to, data: message.data });
    case "leave":
      return ok({ type: "leave" });
    default:
      return assertNever(message);
  }
}

/** Parses a message the server sent to a client. */
export function parseServerMessage(text: string): ParseResult<ServerMessage, "bad-message"> {
  const parsed = serverMessageSchema.safeParse(parseBoundedJson(text, MAX_MESSAGE_BYTES));
  return parsed.success ? ok(parsed.data) : fail("bad-message");
}

/** Serializes a protocol message for the wire. */
export function encodeMessage(message: ClientMessage | ServerMessage): string {
  return JSON.stringify(message);
}

function assertNever(value: never): never {
  throw new TypeError(`Unexpected variant: ${JSON.stringify(value)}`);
}
