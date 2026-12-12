import { parseClientConfig } from "@circle/protocol";
import type { ClientConfig, ParseResult } from "@circle/protocol";

/** Why the client config could not be loaded. */
export type ConfigLoadError = "unreachable" | "bad-status" | "bad-config";

/** The part of `fetch` the loader uses, so a test can stand in for the network. */
export type ConfigFetch = (
  path: string,
  init: { readonly signal: AbortSignal },
) => Promise<Response>;

/** Same-origin endpoint that serves the client config. */
export const CONFIG_PATH = "/api/config";

/** Longest the loader waits for the server before calling it unreachable. */
const CONFIG_TIMEOUT_MS = 10_000;

/**
 * Loads `GET /api/config`. A network failure, the time limit, and `cancel` firing all read as
 * `unreachable`; a caller that cancelled already knows and drops the result.
 */
export async function loadClientConfig(
  fetchConfig: ConfigFetch,
  cancel: AbortSignal,
): Promise<ParseResult<ClientConfig, ConfigLoadError>> {
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(CONFIG_TIMEOUT_MS)]);
  const body = await readBody(fetchConfig, signal);
  return body.ok ? parseClientConfig(body.value) : body;
}

async function readBody(
  fetchConfig: ConfigFetch,
  signal: AbortSignal,
): Promise<ParseResult<string, "unreachable" | "bad-status">> {
  try {
    const response = await fetchConfig(CONFIG_PATH, { signal });
    if (!response.ok) return { ok: false, error: "bad-status" };
    return { ok: true, value: await response.text() };
  } catch (error) {
    if (isNetworkFailure(error)) return { ok: false, error: "unreachable" };
    throw error;
  }
}

/** `fetch` rejects with a TypeError when the network fails and a DOMException when aborted. */
function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  return (
    error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

/** WebSocket URL of the signaling endpoint on the page's own origin. */
export function signalingUrl(location: {
  readonly protocol: string;
  readonly host: string;
}): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}
