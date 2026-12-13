import { createPeerId, createRoomId, parseDisplayName } from "@circle/protocol";
import type { ClientMessage, DisplayName, Peer, PeerId, ServerMessage } from "@circle/protocol";
import { CallSession } from "../src/session.ts";
import type {
  DataChannelLike,
  EventHandler,
  IceCandidateLike,
  LocalAudioStream,
  LocalAudioTrack,
  PeerConnectionLike,
} from "../src/rtc.ts";
import type { SignalingTransport, Unsubscribe } from "../src/transport.ts";

export class FakeTransport implements SignalingTransport {
  readonly sent: ClientMessage[] = [];
  closed = false;
  readonly #messageListeners = new Set<(message: ServerMessage) => void>();
  readonly #closeListeners = new Set<() => void>();

  connect(): Promise<void> {
    return Promise.resolve();
  }

  send(message: ClientMessage): void {
    this.sent.push(message);
  }

  onMessage(listener: (message: ServerMessage) => void): Unsubscribe {
    this.#messageListeners.add(listener);
    return () => this.#messageListeners.delete(listener);
  }

  onClose(listener: () => void): Unsubscribe {
    this.#closeListeners.add(listener);
    return () => this.#closeListeners.delete(listener);
  }

  close(): void {
    this.closed = true;
  }

  deliver(message: ServerMessage): void {
    for (const listener of this.#messageListeners) listener(message);
  }

  dropConnection(): void {
    for (const listener of this.#closeListeners) listener();
  }
}

export class FakeDataChannel implements DataChannelLike {
  readyState: RTCDataChannelState = "open";
  onmessage: EventHandler<{ readonly data: unknown }> | null = null;
  onopen: EventHandler<unknown> | null = null;
  onclose: EventHandler<unknown> | null = null;
  readonly sent: string[] = [];

  /** Moves a connecting channel to open and fires its open event, as a browser does. */
  open(): void {
    this.readyState = "open";
    this.onopen?.({});
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.readyState = "closed";
  }

  /** Closes the channel from the remote side and fires its close event, as a browser does. */
  closeRemotely(): void {
    this.readyState = "closed";
    this.onclose?.({});
  }

  receive(data: unknown): void {
    this.onmessage?.({ data });
  }
}

/** Records every call and moves through signaling states like a browser would, synchronously. */
export class FakePeerConnection implements PeerConnectionLike {
  signalingState: RTCSignalingState = "stable";
  connectionState: RTCPeerConnectionState = "new";
  localDescription: { readonly type: RTCSdpType; readonly sdp: string } | null = null;
  onnegotiationneeded: EventHandler<unknown> | null = null;
  onicecandidate: EventHandler<{ readonly candidate: IceCandidateLike | null }> | null = null;
  onconnectionstatechange: EventHandler<unknown> | null = null;
  ontrack: EventHandler<{ readonly streams: readonly MediaStream[] }> | null = null;
  readonly remoteDescriptions: RTCSessionDescriptionInit[] = [];
  readonly candidates: (RTCIceCandidateInit | null)[] = [];
  readonly tracks: LocalAudioTrack[] = [];
  readonly channels: { readonly label: string; readonly init: RTCDataChannelInit }[] = [];
  readonly channel = new FakeDataChannel();
  closed = false;

  constructor(readonly config: RTCConfiguration) {}

  setLocalDescription(): Promise<void> {
    const answering = this.signalingState === "have-remote-offer";
    this.localDescription = answering
      ? { type: "answer", sdp: "fake-answer" }
      : { type: "offer", sdp: "fake-offer" };
    this.signalingState = answering ? "stable" : "have-local-offer";
    return Promise.resolve();
  }

  #heldRemoteDescription: Promise<void> | null = null;

  /** Makes the next setRemoteDescription stay pending until the returned function is called. */
  holdNextRemoteDescription(): () => void {
    const { promise, resolve } = Promise.withResolvers<void>();
    this.#heldRemoteDescription = promise;
    return resolve;
  }

  async setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    const held = this.#heldRemoteDescription;
    this.#heldRemoteDescription = null;
    if (held !== null) await held;
    this.remoteDescriptions.push(description);
    this.signalingState = description.type === "offer" ? "have-remote-offer" : "stable";
  }

  #candidateError: Error | null = null;

  /** Makes the next addIceCandidate reject with `error`. */
  failNextCandidate(error: Error): void {
    this.#candidateError = error;
  }

  addIceCandidate(candidate: RTCIceCandidateInit | null): Promise<void> {
    const error = this.#candidateError;
    this.#candidateError = null;
    if (error !== null) return Promise.reject(error);
    this.candidates.push(candidate);
    return Promise.resolve();
  }

  addTrack(track: LocalAudioTrack): void {
    this.tracks.push(track);
  }

  createDataChannel(label: string, init: RTCDataChannelInit): DataChannelLike {
    this.channels.push({ label, init });
    return this.channel;
  }

  close(): void {
    this.closed = true;
  }
}

export class FakeAudioStream implements LocalAudioStream {
  constructor(readonly tracks: readonly LocalAudioTrack[]) {}

  getAudioTracks(): readonly LocalAudioTrack[] {
    return this.tracks;
  }
}

export function displayName(text: string): DisplayName {
  const name = parseDisplayName(text);
  if (name === undefined) throw new Error(`test name is not a display name: ${text}`);
  return name;
}

/** Fresh random peer ids, sorted ascending so tests can choose which side is polite. */
export function sortedPeerIds(count: number): readonly PeerId[] {
  return Array.from({ length: count }, () => createPeerId()).sort();
}

export function peer(id: PeerId, name: string): Peer {
  return { id, name: displayName(name) };
}

/** Lets the session's promise chains (negotiation, signal handling) run to completion. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
}

export function createHarness(trackCount = 1) {
  const transport = new FakeTransport();
  const connections: FakePeerConnection[] = [];
  const tracks = Array.from({ length: trackCount }, () => ({ enabled: true }));
  const session = new CallSession({
    transport,
    roomId: createRoomId(),
    displayName: displayName("Me"),
    localStream: new FakeAudioStream(tracks),
    iceServers: [{ urls: "stun:stun.example.org" }],
    peerConnectionFactory: (config) => {
      const connection = new FakePeerConnection(config);
      connections.push(connection);
      return connection;
    },
  });
  return { transport, connections, tracks, session };
}
