import {
  CLOSING_ERROR_CODES,
  createPeerId,
  parseClientMessage,
  PROTOCOL_VERSION,
} from "@circle/protocol";
import type { ClientMessage, ErrorCode, Peer, PeerId, RoomId, SignalData } from "@circle/protocol";
import { POLICY_VIOLATION_CLOSE_CODE } from "./connection.ts";
import type { Connection } from "./connection.ts";

/** Room size used when `RoomRegistryOptions.capacity` is omitted. */
export const DEFAULT_ROOM_CAPACITY = 10;

/** Settings for a `RoomRegistry`. */
export type RoomRegistryOptions = {
  /** Most peers one room holds at once: a positive integer, `DEFAULT_ROOM_CAPACITY` when omitted. */
  readonly capacity?: number;
};

type Member = { readonly peer: Peer; readonly connection: Connection };
type Members = Map<PeerId, Member>;
type Membership = { readonly room: RoomId; readonly members: Members; readonly peer: Peer };
type JoinMessage = Extract<ClientMessage, { readonly type: "join" }>;

const ERROR_TEXT = {
  "bad-message": "Malformed or unexpected message.",
  "bad-room": "Malformed room id.",
  "room-full": "The room is full.",
  "not-joined": "Join a room first.",
  "version-mismatch": `Unsupported protocol version; the server speaks version ${PROTOCOL_VERSION}.`,
} as const satisfies Record<ErrorCode, string>;

/**
 * Every room on one server and which connection is which peer.
 * Adapters feed it raw client text and transport closes; it answers through `Connection`.
 */
export class RoomRegistry {
  readonly #capacity: number;
  readonly #rooms = new Map<RoomId, Members>();
  readonly #memberships = new Map<Connection, Membership>();

  /** @throws RangeError when `capacity` is not a positive integer. */
  constructor(options: RoomRegistryOptions = {}) {
    const capacity = options.capacity ?? DEFAULT_ROOM_CAPACITY;
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError(`Room capacity must be a positive integer, got ${capacity}.`);
    }
    this.#capacity = capacity;
  }

  /** Handles one raw text message a client sent over `connection`. */
  handleMessage(connection: Connection, text: string): void {
    const parsed = parseClientMessage(text);
    if (!parsed.ok) {
      reject(connection, parsed.error);
      return;
    }
    const message = parsed.value;
    switch (message.type) {
      case "join":
        this.#join(connection, message);
        return;
      case "signal":
        this.#signal(connection, message.to, message.data);
        return;
      case "leave":
        this.#leave(connection);
        return;
      default:
        assertNever(message);
    }
  }

  /** Forgets `connection` after its transport closed; announces the departure if it was in a room. */
  handleClose(connection: Connection): void {
    const membership = this.#memberships.get(connection);
    if (membership !== undefined) this.#remove(connection, membership);
  }

  #join(connection: Connection, message: JoinMessage): void {
    if (this.#memberships.has(connection)) {
      reject(connection, "bad-message");
      return;
    }
    const members: Members = this.#rooms.get(message.room) ?? new Map();
    if (members.size >= this.#capacity) {
      reject(connection, "room-full");
      return;
    }
    const peer: Peer = { id: createPeerId(), name: message.name };
    const others = [...members.values()];
    members.set(peer.id, { peer, connection });
    this.#rooms.set(message.room, members);
    this.#memberships.set(connection, { room: message.room, members, peer });
    connection.send({
      type: "welcome",
      v: PROTOCOL_VERSION,
      self: peer,
      peers: others.map((other) => other.peer),
    });
    for (const other of others) other.connection.send({ type: "peer-joined", peer });
  }

  #signal(connection: Connection, to: PeerId, data: SignalData): void {
    const membership = this.#memberships.get(connection);
    if (membership === undefined) {
      reject(connection, "not-joined");
      return;
    }
    const target = to === membership.peer.id ? undefined : membership.members.get(to);
    if (target === undefined) {
      reject(connection, "bad-message");
      return;
    }
    target.connection.send({ type: "signal", from: membership.peer.id, data });
  }

  #leave(connection: Connection): void {
    const membership = this.#memberships.get(connection);
    if (membership === undefined) {
      reject(connection, "not-joined");
      return;
    }
    this.#remove(connection, membership);
  }

  #remove(connection: Connection, { room, members, peer }: Membership): void {
    this.#memberships.delete(connection);
    members.delete(peer.id);
    if (members.size === 0) this.#rooms.delete(room);
    for (const other of members.values()) other.connection.send({ type: "peer-left", id: peer.id });
  }
}

function reject(connection: Connection, code: ErrorCode): void {
  connection.send({ type: "error", code, message: ERROR_TEXT[code] });
  if (CLOSING_ERROR_CODES.has(code))
    connection.close(POLICY_VIOLATION_CLOSE_CODE, ERROR_TEXT[code]);
}

function assertNever(value: never): never {
  throw new TypeError(`Unexpected variant: ${JSON.stringify(value)}`);
}
