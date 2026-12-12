import type { DisplayName, ErrorCode, Peer, PeerId } from "@circle/protocol";

/** Why a session ended without the user leaving. */
export type SessionFailure =
  | { readonly cause: "server-error"; readonly code: ErrorCode }
  | { readonly cause: "connect-failed"; readonly error: unknown }
  | { readonly cause: "transport-closed" };

/**
 * Lifecycle of a call session:
 * `idle` -> `connecting` (join sent) -> `joined` (welcome received) -> `left` or `failed`.
 */
export type SessionStatus =
  | { readonly kind: "idle" }
  | { readonly kind: "connecting" }
  | { readonly kind: "joined" }
  | { readonly kind: "left" }
  | { readonly kind: "failed"; readonly failure: SessionFailure };

/** One remote participant of the room. */
export interface Participant {
  readonly id: PeerId;
  readonly name: DisplayName;
  /** State of the peer connection to this participant; `failed` also when negotiation threw. */
  readonly connectionState: RTCPeerConnectionState;
  /** The participant's audio, once their track arrived. */
  readonly stream: MediaStream | undefined;
}

/** One chat message in the room log, sent by this client or received from a participant. */
export interface ChatEntry {
  readonly id: string;
  readonly sender: Peer;
  readonly text: string;
  /** Sender's clock, in milliseconds since the Unix epoch. */
  readonly sentAt: number;
}

/** Immutable snapshot of a call session; a new object is published on every change. */
export interface CallState {
  readonly status: SessionStatus;
  /** This client as the server named it; undefined until joined. */
  readonly self: Peer | undefined;
  readonly participants: readonly Participant[];
  readonly chat: readonly ChatEntry[];
  readonly muted: boolean;
  /** Latest error the server reported without ending the session. */
  readonly lastError: ErrorCode | undefined;
}

/** Reasons {@link CallSession.sendChat} can refuse a message. */
export type SendChatError = "not-joined" | "empty" | "too-long";

/** Outcome of {@link CallSession.sendChat}. */
export type SendChatResult =
  | { readonly ok: true; readonly entry: ChatEntry }
  | { readonly ok: false; readonly error: SendChatError };

/** A session method was called in a status that does not allow it. */
export class CallSessionStateError extends Error {
  override readonly name = "CallSessionStateError";
}
