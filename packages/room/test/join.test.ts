import { describe, expect, test } from "bun:test";
import { createRoomId, MAX_MESSAGE_BYTES, PROTOCOL_VERSION } from "@circle/protocol";
import { DEFAULT_ROOM_CAPACITY, POLICY_VIOLATION_CLOSE_CODE, RoomRegistry } from "../src/index.ts";
import type { ServerMessage } from "@circle/protocol";
import { clearAll, displayName, FakeConnection, joinAs, joinText } from "./support.ts";

describe("join", () => {
  test("welcomes the first peer with its own id and name and no peers", () => {
    const registry = new RoomRegistry();
    const connection = new FakeConnection();
    registry.handleMessage(connection, joinText(createRoomId(), "  Ada  "));
    const [welcome] = connection.sent;
    expect(connection.sent).toHaveLength(1);
    expect(welcome).toMatchObject({ type: "welcome", v: PROTOCOL_VERSION, peers: [] });
    expect(welcome).toHaveProperty("self.name", "Ada");
  });

  test("welcomes a later peer with the existing peers and announces it to them", () => {
    const registry = new RoomRegistry();
    const room = createRoomId();
    const ada = joinAs(registry, room, "Ada");
    const bob = joinAs(registry, room, "Bob");
    const carol = new FakeConnection();
    registry.handleMessage(carol, joinText(room, "Carol"));

    const [welcome] = carol.sent;
    if (welcome?.type !== "welcome") throw new TypeError("expected a welcome");
    expect(welcome.peers).toEqual([
      { id: ada.id, name: displayName("Ada") },
      { id: bob.id, name: displayName("Bob") },
    ]);
    expect(new Set([ada.id, bob.id, welcome.self.id]).size).toBe(3);
    const announced: ServerMessage = { type: "peer-joined", peer: welcome.self };
    expect(ada.connection.sent).toEqual([
      { type: "peer-joined", peer: { id: bob.id, name: displayName("Bob") } },
      announced,
    ]);
    expect(bob.connection.sent).toEqual([announced]);
  });

  test("keeps rooms apart: a join is announced only inside its own room", () => {
    const registry = new RoomRegistry();
    const ada = joinAs(registry, createRoomId(), "Ada");
    const bob = new FakeConnection();
    registry.handleMessage(bob, joinText(createRoomId(), "Bob"));
    expect(bob.sent[0]).toMatchObject({ type: "welcome", peers: [] });
    expect(ada.connection.sent).toEqual([]);
  });

  test("rejects a second join on the same connection with bad-message and keeps it open", () => {
    const registry = new RoomRegistry();
    const room = createRoomId();
    const ada = joinAs(registry, room, "Ada");
    const bob = joinAs(registry, room, "Bob");
    clearAll(ada, bob);

    registry.handleMessage(bob.connection, joinText(createRoomId(), "Bob"));
    expect(bob.connection.sent).toEqual([
      expect.objectContaining({ type: "error", code: "bad-message" }),
    ]);
    expect(bob.connection.closes).toEqual([]);
    expect(ada.connection.sent).toEqual([]);
  });
});

describe("capacity", () => {
  test("rejects a join beyond the configured capacity with room-full and closes it", () => {
    const registry = new RoomRegistry({ capacity: 2 });
    const room = createRoomId();
    const members = [joinAs(registry, room, "Ada"), joinAs(registry, room, "Bob")];
    clearAll(...members);

    const late = new FakeConnection();
    registry.handleMessage(late, joinText(room, "Carol"));
    expect(late.sent).toEqual([expect.objectContaining({ type: "error", code: "room-full" })]);
    expect(late.closes).toEqual([
      { code: POLICY_VIOLATION_CLOSE_CODE, reason: expect.any(String) },
    ]);
    for (const { connection } of members) expect(connection.sent).toEqual([]);
  });

  test(`admits ${DEFAULT_ROOM_CAPACITY} peers by default and rejects the next`, () => {
    const registry = new RoomRegistry();
    const room = createRoomId();
    for (let i = 0; i < DEFAULT_ROOM_CAPACITY; i += 1) joinAs(registry, room, `Peer ${i}`);
    const late = new FakeConnection();
    registry.handleMessage(late, joinText(room, "Late"));
    expect(late.sent).toEqual([expect.objectContaining({ type: "error", code: "room-full" })]);
  });

  test("counts an emptied room from zero again when it is rejoined", () => {
    const registry = new RoomRegistry({ capacity: 1 });
    const room = createRoomId();
    const ada = joinAs(registry, room, "Ada");
    registry.handleClose(ada.connection);

    const bob = new FakeConnection();
    registry.handleMessage(bob, joinText(room, "Bob"));
    expect(bob.sent).toEqual([expect.objectContaining({ type: "welcome", peers: [] })]);
  });

  test.each([0, -1, 1.5, Number.NaN])("refuses capacity %p", (capacity) => {
    expect(() => new RoomRegistry({ capacity })).toThrow(RangeError);
  });
});

describe("malformed input", () => {
  test("answers a join from another protocol version with version-mismatch and closes it", () => {
    const registry = new RoomRegistry();
    const connection = new FakeConnection();
    registry.handleMessage(connection, joinText(createRoomId(), "Ada", PROTOCOL_VERSION + 1));
    expect(connection.sent).toEqual([
      expect.objectContaining({ type: "error", code: "version-mismatch" }),
    ]);
    expect(connection.closes).toEqual([
      { code: POLICY_VIOLATION_CLOSE_CODE, reason: expect.any(String) },
    ]);
  });

  test("answers a join with a malformed room id with bad-room and keeps it open", () => {
    const registry = new RoomRegistry();
    const connection = new FakeConnection();
    registry.handleMessage(connection, joinText("not-a-room", "Ada"));
    expect(connection.sent).toEqual([expect.objectContaining({ type: "error", code: "bad-room" })]);
    expect(connection.closes).toEqual([]);
  });

  test.each([
    ["non-JSON text", "{"],
    ["an unknown type", JSON.stringify({ type: "dance" })],
    ["an empty name", joinText(createRoomId(), " ")],
    ["oversized input", JSON.stringify({ type: "leave", pad: "x".repeat(MAX_MESSAGE_BYTES) })],
  ])("answers %s with bad-message and keeps it open", (_label, text) => {
    const registry = new RoomRegistry();
    const connection = new FakeConnection();
    registry.handleMessage(connection, text);
    expect(connection.sent).toEqual([
      expect.objectContaining({ type: "error", code: "bad-message" }),
    ]);
    expect(connection.closes).toEqual([]);
  });
});
