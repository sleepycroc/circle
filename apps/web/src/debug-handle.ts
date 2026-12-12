import type { CallSession } from "@circle/client";

/** Name of the global that automated end-to-end checks read; the checks depend on this name. */
const HANDLE_KEY = "__circle";

declare global {
  interface Window {
    /** Defined only while a call session exists. */
    [HANDLE_KEY]: { readonly session: CallSession } | undefined;
  }
}

/** Publishes `session` for end-to-end checks, or clears the handle once the call has ended. */
export function exposeSession(session: CallSession | undefined): void {
  window[HANDLE_KEY] = session === undefined ? undefined : { session };
}
