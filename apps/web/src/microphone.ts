/** Why the microphone could not be used. */
export type MicProblem = "insecure-context" | "denied" | "not-found" | "in-use" | "unavailable";

/** Outcome of asking for the microphone. */
export type MicResult =
  | { readonly ok: true; readonly stream: MediaStream }
  | { readonly ok: false; readonly problem: MicProblem };

/** Names the reason `getUserMedia` refused, from the name of the DOMException it rejected with. */
export function classifyMicError(error: DOMException): MicProblem {
  switch (error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "not-found";
    case "NotReadableError":
    case "AbortError":
      return "in-use";
    default:
      return "unavailable";
  }
}

/**
 * Asks the browser for the microphone: audio only, video off. On a page that is neither HTTPS
 * nor localhost the browser exposes no media devices at all, so that case is reported without
 * asking.
 */
export async function requestMicrophone(): Promise<MicResult> {
  if (!window.isSecureContext) return { ok: false, problem: "insecure-context" };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    return { ok: true, stream };
  } catch (error) {
    if (error instanceof DOMException) return { ok: false, problem: classifyMicError(error) };
    throw error;
  }
}

/** Stops every track so the browser releases the microphone and its recording indicator. */
export function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
}
