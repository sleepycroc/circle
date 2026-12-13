import { parseChatMessage } from "@circle/protocol";
import type { ChatMessage, PeerId, SignalData } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import type {
  DataChannelLike,
  IceCandidateLike,
  LocalAudioStream,
  PeerConnectionLike,
} from "./rtc.ts";

type RemoteDescription = Extract<SignalData, { kind: "description" }>["description"];
type RemoteCandidate = Extract<SignalData, { kind: "candidate" }>["candidate"];

/**
 * Whether this side yields during an offer collision with `remote`.
 * The lower peer id is polite, so the two sides of a pair always disagree.
 */
export function isPolite(self: PeerId, remote: PeerId): boolean {
  return self < remote;
}

/** Callbacks through which a {@link PeerLink} reports to its session. */
export interface PeerLinkEvents {
  /** A negotiation payload to relay to the remote peer. */
  readonly signal: (data: SignalData) => void;
  /** A valid chat message received over the data channel. */
  readonly chat: (message: ChatMessage) => void;
  /** The peer connection changed its connection state. */
  readonly connectionState: (state: RTCPeerConnectionState) => void;
  /** The remote peer's media stream arrived. */
  readonly stream: (stream: MediaStream) => void;
  /** Negotiation failed; the connection cannot be trusted to recover. */
  readonly failure: (error: unknown) => void;
}

/** What a {@link PeerLink} needs to run one side of a peer pair. */
export interface PeerLinkOptions {
  readonly connection: PeerConnectionLike;
  readonly polite: boolean;
  readonly localStream: LocalAudioStream;
  readonly events: PeerLinkEvents;
}

/** Label and id of the chat channel both sides create without negotiating it in-band. */
const CHAT_CHANNEL = { label: "chat", init: { negotiated: true, id: 0 } } as const;

/** Chat messages held for a peer whose channel is still opening; older ones beyond this are dropped. */
const MAX_PENDING_CHAT = 50;

/**
 * One remote peer of the mesh: its peer connection driven by the perfect negotiation
 * pattern, the local audio sent to it, and the chat data channel shared with it.
 */
export class PeerLink {
  readonly #connection: PeerConnectionLike;
  readonly #channel: DataChannelLike;
  readonly #polite: boolean;
  readonly #events: PeerLinkEvents;
  #ignoreOffer = false;
  #pendingChat: readonly string[] = [];
  #work: Promise<void> = Promise.resolve();

  constructor({ connection, polite, localStream, events }: PeerLinkOptions) {
    this.#connection = connection;
    this.#polite = polite;
    this.#events = events;
    this.#channel = connection.createDataChannel(CHAT_CHANNEL.label, { ...CHAT_CHANNEL.init });
    this.#channel.onmessage = (event) => this.#receiveChat(event.data);
    this.#channel.onopen = () => this.#flushPendingChat();
    // A channel that closes before it opens never sends what it held.
    this.#channel.onclose = () => {
      this.#pendingChat = [];
    };
    connection.onnegotiationneeded = () => this.#enqueue(() => this.#negotiate());
    connection.onicecandidate = (event) =>
      events.signal({ kind: "candidate", candidate: copyCandidate(event.candidate) });
    connection.onconnectionstatechange = () => events.connectionState(connection.connectionState);
    connection.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream !== undefined) events.stream(stream);
    };
    for (const track of localStream.getAudioTracks()) connection.addTrack(track, localStream);
  }

  /** Applies a negotiation payload the remote peer sent. */
  receive(data: SignalData): void {
    this.#enqueue(() => this.#handleSignal(data));
  }

  /**
   * Sends encoded chat text, or holds it until the channel opens when it is still connecting;
   * returns whether it was sent or held.
   */
  sendChat(text: string): boolean {
    switch (this.#channel.readyState) {
      case "open":
        this.#channel.send(text);
        return true;
      case "connecting":
        this.#pendingChat = [...this.#pendingChat, text].slice(-MAX_PENDING_CHAT);
        return true;
      case "closing":
      case "closed":
        return false;
      default:
        return assertNever(this.#channel.readyState);
    }
  }

  /** Closes the chat channel and the peer connection. */
  close(): void {
    this.#pendingChat = [];
    this.#channel.close();
    this.#connection.close();
  }

  /**
   * Runs negotiation steps one at a time, in arrival order. Interleaving them lets a remote
   * offer be applied while a local offer is half made, or a candidate be added before the
   * description it belongs to, which leaves both sides stable with ICE never starting.
   * A failing step is reported and the queue moves on to the next one.
   */
  #enqueue(task: () => Promise<void>): void {
    this.#work = this.#work.then(task).catch((error: unknown) => this.#reportFailure(error));
  }

  /** Reports a failed step; a throwing handler is reported globally so it cannot stall the queue. */
  #reportFailure(error: unknown): void {
    try {
      this.#events.failure(error);
    } catch (handlerError) {
      reportError(handlerError);
    }
  }

  #flushPendingChat(): void {
    const pending = this.#pendingChat;
    this.#pendingChat = [];
    for (const text of pending) this.#channel.send(text);
  }

  async #negotiate(): Promise<void> {
    await this.#connection.setLocalDescription();
    this.#sendLocalDescription();
  }

  async #handleSignal(data: SignalData): Promise<void> {
    switch (data.kind) {
      case "description":
        return this.#handleDescription(data.description);
      case "candidate":
        return this.#handleCandidate(data.candidate);
      default:
        return assertNever(data);
    }
  }

  async #handleDescription(description: RemoteDescription): Promise<void> {
    const isOffer = description.type === "offer";
    // Steps run one at a time, so a local offer is never half made here: any offer of ours
    // in flight shows up as a non-stable signaling state.
    const collision = isOffer && this.#connection.signalingState !== "stable";
    this.#ignoreOffer = !this.#polite && collision;
    if (this.#ignoreOffer) return;
    await this.#connection.setRemoteDescription(
      description.sdp === undefined
        ? { type: description.type }
        : { type: description.type, sdp: description.sdp },
    );
    if (!isOffer) return;
    await this.#connection.setLocalDescription();
    this.#sendLocalDescription();
  }

  async #handleCandidate(candidate: RemoteCandidate): Promise<void> {
    try {
      await this.#connection.addIceCandidate(
        candidate === null
          ? null
          : {
              candidate: candidate.candidate,
              sdpMid: candidate.sdpMid ?? null,
              sdpMLineIndex: candidate.sdpMLineIndex ?? null,
              usernameFragment: candidate.usernameFragment ?? null,
            },
      );
    } catch (error) {
      // Candidates for an offer we ignored during a collision are expected to fail.
      if (!this.#ignoreOffer) throw error;
    }
  }

  #sendLocalDescription(): void {
    const description = this.#connection.localDescription;
    if (description === null) throw new Error("setLocalDescription left no local description");
    this.#events.signal({
      kind: "description",
      description: { type: description.type, sdp: description.sdp },
    });
  }

  #receiveChat(data: unknown): void {
    if (typeof data !== "string") return;
    const parsed = parseChatMessage(data);
    if (parsed.ok) this.#events.chat(parsed.value);
  }
}

function copyCandidate(candidate: IceCandidateLike | null): RemoteCandidate {
  if (candidate === null) return null;
  return {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid,
    sdpMLineIndex: candidate.sdpMLineIndex,
    usernameFragment: candidate.usernameFragment,
  };
}
