import { z } from "zod";
import { parseBoundedJson } from "./json.ts";
import { fail, ok } from "./result.ts";
import type { ParseResult } from "./result.ts";

const MAX_CONFIG_BYTES = 64 * 1024;

export const iceServerSchema = z
  .object({
    urls: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
    username: z.string().optional(),
    credential: z.string().optional(),
  })
  .readonly();
export type IceServer = z.infer<typeof iceServerSchema>;

export const clientConfigSchema = z
  .object({ iceServers: z.array(iceServerSchema).readonly() })
  .readonly();
/** Body of `GET /api/config`: what a client needs before it joins a room. */
export type ClientConfig = z.infer<typeof clientConfigSchema>;

/** Parses the JSON text of a `GET /api/config` response. */
export function parseClientConfig(text: string): ParseResult<ClientConfig, "bad-config"> {
  const parsed = clientConfigSchema.safeParse(parseBoundedJson(text, MAX_CONFIG_BYTES));
  return parsed.success ? ok(parsed.data) : fail("bad-config");
}
