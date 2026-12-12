import { parseDisplayName, parseServerMessage, PROTOCOL_VERSION } from "@circle/protocol";
import type { DisplayName, PeerId, ServerMessage, SignalData } from "@circle/protocol";
import { startServer } from "../src/index.ts";
import type { Config, ServerHandle } from "../src/index.ts";

const WAIT_MS = 2000;

export const TEST_CONFIG: Config = {
  host: "127.0.0.1",
  port: 0,
  roomCapacity: 10,
  iceServers: [{ urls: "stun:stun.example.test:3478" }],
};

export function displayName(text: string): DisplayName {
  const parsed = parseDisplayName(text);
  if (parsed === undefined) throw new TypeError(`invalid test name: ${text}`);
  return parsed;
}

export const SIGNAL_DATA: SignalData = { kind: "candidate", candidate: null };

/** Starts a server on a free port with `TEST_CONFIG` plus `overrides`. */
export function startTestServer(overrides: Partial<Config> = {}): ServerHandle {
  return startServer({ ...TEST_CONFIG, ...overrides });
}

function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), WAIT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** A real WebSocket client that buffers every server message from the moment it connects. */
export class TestClient {
  readonly #socket: WebSocket;
  readonly #inbox: ServerMessage[] = [];
  readonly #waiters: ((message: ServerMessage) => void)[] = [];
  readonly #closed: Promise<CloseEvent>;

  private constructor(socket: WebSocket) {
    this.#socket = socket;
    this.#closed = new Promise((resolve) => socket.addEventListener("close", resolve));
    socket.addEventListener("message", (event) => {
      const parsed = parseServerMessage(String(event.data));
      if (!parsed.ok) throw new TypeError(`server sent a malformed message: ${String(event.data)}`);
      const waiter = this.#waiters.shift();
      if (waiter === undefined) this.#inbox.push(parsed.value);
      else waiter(parsed.value);
    });
  }

  static async connect(server: ServerHandle): Promise<TestClient> {
    const socket = new WebSocket(new URL("/ws", server.url.href.replace(/^http/, "ws")));
    const opened = new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => resolve());
      socket.addEventListener("error", () => reject(new Error("WebSocket failed to open")));
    });
    await withTimeout(opened, "the WebSocket to open");
    return new TestClient(socket);
  }

  /** Resolves with the next server message, in arrival order. */
  next(): Promise<ServerMessage> {
    const buffered = this.#inbox.shift();
    if (buffered !== undefined) return Promise.resolve(buffered);
    return withTimeout(new Promise((resolve) => this.#waiters.push(resolve)), "a server message");
  }

  /** Resolves when the server or the client closed the socket. */
  closed(): Promise<CloseEvent> {
    return withTimeout(this.#closed, "the socket to close");
  }

  send(data: string | Uint8Array<ArrayBuffer>): void {
    this.#socket.send(data);
  }

  sendJson(value: unknown): void {
    this.#socket.send(JSON.stringify(value));
  }

  close(): void {
    this.#socket.close();
  }

  /** Joins `room` and returns the id the server assigned, after its welcome. */
  async join(room: string, name: string): Promise<PeerId> {
    this.sendJson({ type: "join", v: PROTOCOL_VERSION, room, name });
    const welcome = await this.next();
    if (welcome.type !== "welcome") throw new TypeError(`expected welcome, got ${welcome.type}`);
    return welcome.self.id;
  }
}
