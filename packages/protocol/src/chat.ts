import { z } from "zod";
import { parseBoundedJson } from "./json.ts";
import { fail, ok } from "./result.ts";
import type { ParseResult } from "./result.ts";

export const MAX_CHAT_TEXT_LENGTH = 2000;
const MAX_CHAT_MESSAGE_BYTES = 16 * 1024;

const chatMessageSchema = z
  .object({
    type: z.literal("chat"),
    id: z.string().min(1).max(64),
    text: z.string().min(1).max(MAX_CHAT_TEXT_LENGTH),
    sentAt: z.number().int().nonnegative(),
  })
  .readonly();

/** One in-room chat message, sent peer to peer over the WebRTC data channel. */
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** Parses a chat message received from a peer. */
export function parseChatMessage(text: string): ParseResult<ChatMessage, "bad-message"> {
  const parsed = chatMessageSchema.safeParse(parseBoundedJson(text, MAX_CHAT_MESSAGE_BYTES));
  return parsed.success ? ok(parsed.data) : fail("bad-message");
}
