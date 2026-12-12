import { encodeMessage, parseServerMessage } from "@circle/protocol";
import type { ClientMessage, ServerMessage } from "@circle/protocol";

/** Stops a subscription. */
export type Unsubscribe = () => void;

/** Signaling channel between one client and the server, speaking `@circle/protocol`. */
export interface SignalingTransport {
  /** Opens the channel; resolves once messages can be sent. */
  connect(): Promise<void>;
  /** Sends one message to the server. Only valid after {@link SignalingTransport.connect} resolved. */
  send(message: ClientMessage): void;
  /** Calls `listener` with every well-formed message the server sends. */
  onMessage(listener: (message: ServerMessage) => void): Unsubscribe;
  /** Calls `listener` once the channel has closed, whichever side closed it. */
  onClose(listener: () => void): Unsubscribe;
  /** Closes the channel. */
  close(): void;
}

/** A signaling transport could not be used as asked. */
export class SignalingTransportError extends Error {
  override readonly name = "SignalingTransportError";
}

/** {@link SignalingTransport} over a browser `WebSocket`. Frames that do not parse are ignored. */
export class WebSocketTransport implements SignalingTransport {
  readonly #url: string;
  readonly #messageListeners = new Set<(message: ServerMessage) => void>();
  readonly #closeListeners = new Set<() => void>();
  #socket: WebSocket | undefined;

  /** @param url WebSocket URL of the signaling endpoint, for example `wss://host/ws`. */
  constructor(url: string) {
    this.#url = url;
  }

  connect(): Promise<void> {
    if (this.#socket !== undefined) {
      return Promise.reject(new SignalingTransportError("connect() was already called"));
    }
    const socket = new WebSocket(this.#url);
    this.#socket = socket;
    socket.onmessage = (event) => {
      if (typeof event.data !== "string") return;
      const parsed = parseServerMessage(event.data);
      if (!parsed.ok) return;
      for (const listener of this.#messageListeners) listener(parsed.value);
    };
    socket.onclose = () => {
      for (const listener of this.#closeListeners) listener();
    };
    return new Promise((resolve, reject) => {
      socket.onopen = () => resolve();
      socket.onerror = () =>
        reject(new SignalingTransportError(`could not connect to ${this.#url}`));
    });
  }

  send(message: ClientMessage): void {
    if (this.#socket === undefined) {
      throw new SignalingTransportError("send() before connect()");
    }
    this.#socket.send(encodeMessage(message));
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
    this.#socket?.close();
  }
}
