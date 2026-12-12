import { z } from "zod";

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ROOM_ID_BYTES = 16;
const PEER_ID_BYTES = 12;
/** 16 random bytes encode to 22 base64url characters without padding. */
const ROOM_ID_LENGTH = 22;
const PEER_ID_LENGTH = 16;

export const roomIdSchema = z.string().length(ROOM_ID_LENGTH).regex(BASE64URL).brand<"RoomId">();
/** Unguessable identifier of a room: 128 random bits, base64url encoded. */
export type RoomId = z.infer<typeof roomIdSchema>;

export const peerIdSchema = z.string().length(PEER_ID_LENGTH).regex(BASE64URL).brand<"PeerId">();
/** Identifier the server assigns to one participant connection. */
export type PeerId = z.infer<typeof peerIdSchema>;

export const MAX_DISPLAY_NAME_LENGTH = 32;

export const displayNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_DISPLAY_NAME_LENGTH)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u)
  .brand<"DisplayName">();
/** Name a participant shows to the room: trimmed, 1-32 characters, no control or invisible format characters. */
export type DisplayName = z.infer<typeof displayNameSchema>;

function randomBase64Url(byteLength: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** Creates a new random room id using the Web Crypto API. */
export function createRoomId(): RoomId {
  return roomIdSchema.parse(randomBase64Url(ROOM_ID_BYTES));
}

/** Creates a new random peer id using the Web Crypto API. */
export function createPeerId(): PeerId {
  return peerIdSchema.parse(randomBase64Url(PEER_ID_BYTES));
}

/** Returns the room id, or undefined when the text is not a well-formed room id. */
export function parseRoomId(text: string): RoomId | undefined {
  const result = roomIdSchema.safeParse(text);
  return result.success ? result.data : undefined;
}

/** Returns the display name, or undefined when the text is not an acceptable name. */
export function parseDisplayName(text: string): DisplayName | undefined {
  const result = displayNameSchema.safeParse(text);
  return result.success ? result.data : undefined;
}
