import type { IceServer } from "@circle/protocol";

/**
 * Event callback slot. Declared through a method so its parameter is checked bivariantly,
 * which lets the browser's richer event types (RTCTrackEvent, MessageEvent, ...) satisfy it.
 */
export type EventHandler<E> = { bivarianceHack(event: E): void }["bivarianceHack"];

/** The part of a `MediaStreamTrack` the call engine uses: muting flips `enabled`. */
export interface LocalAudioTrack {
  enabled: boolean;
}

/** The part of a local `MediaStream` the call engine uses: its audio tracks. */
export interface LocalAudioStream {
  getAudioTracks(): readonly LocalAudioTrack[];
}

/** The fields of an `RTCIceCandidate` relayed to the remote peer. */
export interface IceCandidateLike {
  readonly candidate: string;
  readonly sdpMid: string | null;
  readonly sdpMLineIndex: number | null;
  readonly usernameFragment: string | null;
}

/** The part of an `RTCDataChannel` the call engine uses for chat. */
export interface DataChannelLike {
  readonly readyState: RTCDataChannelState;
  onmessage: EventHandler<{ readonly data: unknown }> | null;
  onopen: EventHandler<unknown> | null;
  onclose: EventHandler<unknown> | null;
  send(data: string): void;
  close(): void;
}

/**
 * The part of an `RTCPeerConnection` the call engine uses.
 * A real `RTCPeerConnection` satisfies it; tests supply small in-memory fakes.
 */
export interface PeerConnectionLike {
  readonly signalingState: RTCSignalingState;
  readonly connectionState: RTCPeerConnectionState;
  readonly localDescription: { readonly type: RTCSdpType; readonly sdp: string } | null;
  onnegotiationneeded: EventHandler<unknown> | null;
  onicecandidate: EventHandler<{ readonly candidate: IceCandidateLike | null }> | null;
  onconnectionstatechange: EventHandler<unknown> | null;
  ontrack: EventHandler<{ readonly streams: readonly MediaStream[] }> | null;
  setLocalDescription(): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  addIceCandidate(candidate: RTCIceCandidateInit | null): Promise<void>;
  addTrack(track: LocalAudioTrack, stream: LocalAudioStream): unknown;
  createDataChannel(label: string, init: RTCDataChannelInit): DataChannelLike;
  close(): void;
}

/** Creates the peer connection for one remote peer. */
export type PeerConnectionFactory = (config: RTCConfiguration) => PeerConnectionLike;

/** Factory used when the caller supplies none: the browser's `RTCPeerConnection`. */
export const browserPeerConnectionFactory: PeerConnectionFactory = (config) =>
  new RTCPeerConnection(config);

/** Converts an ICE server from the protocol config into the shape `RTCConfiguration` takes. */
export function toRtcIceServer(server: IceServer): RTCIceServer {
  return {
    urls: server.urls,
    ...(server.username === undefined ? {} : { username: server.username }),
    ...(server.credential === undefined ? {} : { credential: server.credential }),
  };
}
