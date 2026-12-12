import { CLOSING_ERROR_CODES, MAX_CHAT_TEXT_LENGTH, PROTOCOL_VERSION } from "@circle/protocol";
import type {
  ChatMessage,
  DisplayName,
  ErrorCode,
  IceServer,
  Peer,
  PeerId,
  RoomId,
  ServerMessage,
} from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import { isPolite, PeerLink } from "./peer-link.ts";
import { browserPeerConnectionFactory, toRtcIceServer } from "./rtc.ts";
import type { LocalAudioStream, PeerConnectionFactory } from "./rtc.ts";
import { CallSessionStateError } from "./state.ts";
import type {
  CallState,
  ChatEntry,
  Participant,
  SendChatResult,
  SessionFailure,
  SessionStatus,
} from "./state.ts";
import type { SignalingTransport, Unsubscribe } from "./transport.ts";

/** Everything a {@link CallSession} needs; the caller owns the media and the server URL. */
export interface CallSessionOptions {
  readonly transport: SignalingTransport;
  readonly roomId: RoomId;
  readonly displayName: DisplayName;
  /** Local microphone stream, for example from `getUserMedia({ audio: true })`. */
  readonly localStream: LocalAudioStream;
  /** ICE servers from `GET /api/config`. */
  readonly iceServers: readonly IceServer[];
  /** Creates peer connections; defaults to the browser's `RTCPeerConnection`. */
  readonly peerConnectionFactory?: PeerConnectionFactory;
}

/** Listener for {@link CallSession.subscribe}. */
export type CallStateListener = (state: CallState) => void;

/**
 * A client's membership in one room: a full mesh of peer connections carrying voice,
 * plus in-room chat over a data channel per peer. UI reads it through {@link CallSession.subscribe}.
 */
export class CallSession {
  readonly #options: CallSessionOptions;
  readonly #rtcConfig: RTCConfiguration;
  readonly #createConnection: PeerConnectionFactory;
  readonly #links = new Map<PeerId, PeerLink>();
  readonly #participants = new Map<PeerId, Participant>();
  readonly #listeners = new Set<CallStateListener>();
  #transportSubscriptions: readonly Unsubscribe[] = [];
  #joinSent = false;
  #status: SessionStatus = { kind: "idle" };
  #self: Peer | undefined;
  #chat: readonly ChatEntry[] = [];
  #muted = false;
  #lastError: ErrorCode | undefined;
  #state: CallState;

  constructor(options: CallSessionOptions) {
    this.#options = options;
    this.#rtcConfig = { iceServers: options.iceServers.map(toRtcIceServer) };
    this.#createConnection = options.peerConnectionFactory ?? browserPeerConnectionFactory;
    this.#state = this.#snapshot();
  }

  /** Current state snapshot; the same object until the next change. */
  getState(): CallState {
    return this.#state;
  }

  /** Calls `listener` now with the current state and again after every change. */
  subscribe(listener: CallStateListener): Unsubscribe {
    this.#listeners.add(listener);
    listener(this.#state);
    return () => this.#listeners.delete(listener);
  }

  /**
   * Connects the transport and asks to join the room. Resolves once the join is sent;
   * the status turns `joined` when the server welcomes this client, or `failed`.
   * @throws CallSessionStateError when the session is not `idle`.
   */
  async join(): Promise<void> {
    if (this.#status.kind !== "idle") {
      throw new CallSessionStateError(`join() needs an idle session, not ${this.#status.kind}`);
    }
    const { transport, roomId, displayName } = this.#options;
    this.#transportSubscriptions = [
      transport.onMessage((message) => this.#handleMessage(message)),
      transport.onClose(() => this.#handleTransportClose()),
    ];
    this.#setStatus({ kind: "connecting" });
    try {
      await transport.connect();
    } catch (error) {
      if (this.#isConnecting()) this.#fail({ cause: "connect-failed", error });
      return;
    }
    if (!this.#isConnecting()) return;
    transport.send({ type: "join", v: PROTOCOL_VERSION, room: roomId, name: displayName });
    this.#joinSent = true;
  }

  /** Mutes or unmutes every local audio track for all peers at once. */
  setMuted(muted: boolean): void {
    for (const track of this.#options.localStream.getAudioTracks()) track.enabled = !muted;
    this.#muted = muted;
    this.#publish();
  }

  /** Sends trimmed `text` to every peer with an open chat channel and adds it to the log. */
  sendChat(text: string): SendChatResult {
    const trimmed = text.trim();
    if (this.#status.kind !== "joined" || this.#self === undefined) {
      return { ok: false, error: "not-joined" };
    }
    if (trimmed.length === 0) return { ok: false, error: "empty" };
    if (trimmed.length > MAX_CHAT_TEXT_LENGTH) return { ok: false, error: "too-long" };
    const message: ChatMessage = {
      type: "chat",
      id: crypto.randomUUID(),
      text: trimmed,
      sentAt: Date.now(),
    };
    const encoded = JSON.stringify(message);
    for (const link of this.#links.values()) link.sendChat(encoded);
    const entry = this.#appendChat(this.#self, message);
    return { ok: true, entry };
  }

  /** Tells the server this client leaves, closes every peer connection and the transport. */
  leave(): void {
    switch (this.#status.kind) {
      case "connecting":
      case "joined":
        if (this.#joinSent) this.#options.transport.send({ type: "leave" });
        this.#teardown();
        this.#setStatus({ kind: "left" });
        return;
      case "idle":
      case "left":
      case "failed":
        return;
      default:
        assertNever(this.#status);
    }
  }

  /** Read through a method so the status narrowed before an `await` is checked again after it. */
  #isConnecting(): boolean {
    return this.#status.kind === "connecting";
  }

  #handleMessage(message: ServerMessage): void {
    switch (message.type) {
      case "welcome":
        this.#self = message.self;
        for (const peer of message.peers) this.#addPeer(peer);
        this.#setStatus({ kind: "joined" });
        return;
      case "peer-joined":
        this.#addPeer(message.peer);
        this.#publish();
        return;
      case "peer-left":
        this.#removePeer(message.id);
        return;
      case "signal":
        this.#links.get(message.from)?.receive(message.data);
        return;
      case "error":
        this.#handleServerError(message.code);
        return;
      default:
        assertNever(message);
    }
  }

  #handleServerError(code: ErrorCode): void {
    if (this.#status.kind === "connecting" || CLOSING_ERROR_CODES.has(code)) {
      this.#fail({ cause: "server-error", code });
      return;
    }
    this.#lastError = code;
    this.#publish();
  }

  #handleTransportClose(): void {
    if (this.#status.kind === "connecting" || this.#status.kind === "joined") {
      this.#fail({ cause: "transport-closed" });
    }
  }

  #addPeer(peer: Peer): void {
    if (this.#self === undefined || this.#links.has(peer.id)) return;
    const link = new PeerLink({
      connection: this.#createConnection(this.#rtcConfig),
      polite: isPolite(this.#self.id, peer.id),
      localStream: this.#options.localStream,
      events: {
        signal: (data) => this.#options.transport.send({ type: "signal", to: peer.id, data }),
        chat: (message) => this.#appendChat(peer, message),
        connectionState: (connectionState) => this.#updateParticipant(peer.id, { connectionState }),
        stream: (stream) => this.#updateParticipant(peer.id, { stream }),
        failure: () => this.#updateParticipant(peer.id, { connectionState: "failed" }),
      },
    });
    this.#links.set(peer.id, link);
    this.#participants.set(peer.id, { ...peer, connectionState: "new", stream: undefined });
  }

  #removePeer(id: PeerId): void {
    this.#links.get(id)?.close();
    this.#links.delete(id);
    if (this.#participants.delete(id)) this.#publish();
  }

  #updateParticipant(
    id: PeerId,
    change: Partial<Pick<Participant, "connectionState" | "stream">>,
  ): void {
    const participant = this.#participants.get(id);
    if (participant === undefined) return;
    this.#participants.set(id, { ...participant, ...change });
    this.#publish();
  }

  #appendChat(sender: Peer, message: ChatMessage): ChatEntry {
    const entry: ChatEntry = {
      id: message.id,
      sender,
      text: message.text,
      sentAt: message.sentAt,
    };
    this.#chat = [...this.#chat, entry];
    this.#publish();
    return entry;
  }

  #fail(failure: SessionFailure): void {
    this.#teardown();
    this.#setStatus({ kind: "failed", failure });
  }

  #teardown(): void {
    for (const unsubscribe of this.#transportSubscriptions) unsubscribe();
    this.#transportSubscriptions = [];
    for (const link of this.#links.values()) link.close();
    this.#links.clear();
    this.#participants.clear();
    this.#options.transport.close();
  }

  #setStatus(status: SessionStatus): void {
    this.#status = status;
    this.#publish();
  }

  #publish(): void {
    this.#state = this.#snapshot();
    for (const listener of this.#listeners) listener(this.#state);
  }

  #snapshot(): CallState {
    return {
      status: this.#status,
      self: this.#self,
      participants: [...this.#participants.values()],
      chat: this.#chat,
      muted: this.#muted,
      lastError: this.#lastError,
    };
  }
}
