import { CallSession, WebSocketTransport } from "@circle/client";
import type { DisplayName, RoomId } from "@circle/protocol";
import { loadClientConfig, signalingUrl } from "./config.ts";
import type { ConfigLoadError } from "./config.ts";
import { requestMicrophone, stopStream } from "./microphone.ts";
import type { MicProblem } from "./microphone.ts";

/** What a join attempt is waiting on. */
export type JoinStep = "microphone" | "server";

/** One attempt to get ready for a call. */
export interface CallRequest {
  readonly roomId: RoomId;
  readonly displayName: DisplayName;
  /** Fires when the person cancels or leaves the page; a late answer is then dropped. */
  readonly cancel: AbortSignal;
  readonly onStep: (step: JoinStep) => void;
}

/** How getting ready ended. Only `ready` leaves the microphone open. */
export type CallPreparation =
  | { readonly kind: "ready"; readonly session: CallSession; readonly stream: MediaStream }
  | { readonly kind: "microphone"; readonly problem: MicProblem }
  | { readonly kind: "config"; readonly error: ConfigLoadError }
  | { readonly kind: "cancelled" };

/**
 * Gets the microphone, loads the server's config, and builds the session without joining it.
 * The microphone is released on every path that does not hand it to a session.
 */
export async function prepareCall(request: CallRequest): Promise<CallPreparation> {
  request.onStep("microphone");
  const mic = await requestMicrophone();
  if (!mic.ok) {
    return request.cancel.aborted
      ? { kind: "cancelled" }
      : { kind: "microphone", problem: mic.problem };
  }
  if (request.cancel.aborted) {
    stopStream(mic.stream);
    return { kind: "cancelled" };
  }
  request.onStep("server");
  const config = await loadClientConfig(
    (path, init) => fetch(path, { ...init, cache: "no-store" }),
    request.cancel,
  );
  if (request.cancel.aborted) {
    stopStream(mic.stream);
    return { kind: "cancelled" };
  }
  if (!config.ok) {
    stopStream(mic.stream);
    return { kind: "config", error: config.error };
  }
  const session = new CallSession({
    transport: new WebSocketTransport(signalingUrl(window.location)),
    roomId: request.roomId,
    displayName: request.displayName,
    localStream: mic.stream,
    iceServers: config.value.iceServers,
  });
  return { kind: "ready", session, stream: mic.stream };
}
