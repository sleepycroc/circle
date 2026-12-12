import { describe, expect, test } from "bun:test";
import { createPeerId, createRoomId } from "@circle/protocol";
import { RoomRegistry } from "../src/index.ts";
import { clearAll, FakeConnection, joinAs, joinText, LEAVE_TEXT, signalText } from "./support.ts";

function roomOfThree() {
  const registry = new RoomRegistry();
  const room = createRoomId();
  const peers = [
    joinAs(registry, room, "Ada"),
    joinAs(registry, room, "Bob"),
    joinAs(registry, room, "Carol"),
  ] as const;
  clearAll(...peers);
  return { registry, room, peers };
}

const error = (code: string) => expect.objectContaining({ type: "error", code });

describe("signal", () => {
  test("delivers to exactly the addressed peer, tagged with the sender", () => {
    const { registry, peers } = roomOfThree();
    const [ada, bob, carol] = peers;
    const data = { kind: "description", description: { type: "offer", sdp: "v=0" } } as const;
    registry.handleMessage(ada.connection, signalText(bob.id, data));
    expect(bob.connection.sent).toEqual([{ type: "signal", from: ada.id, data }]);
    expect(ada.connection.sent).toEqual([]);
    expect(carol.connection.sent).toEqual([]);
  });

  test("never delivers to a peer in another room", () => {
    const { registry, peers } = roomOfThree();
    const [ada] = peers;
    const outsider = joinAs(registry, createRoomId(), "Eve");
    registry.handleMessage(ada.connection, signalText(outsider.id));
    expect(ada.connection.sent).toEqual([error("bad-message")]);
    expect(ada.connection.closes).toEqual([]);
    expect(outsider.connection.sent).toEqual([]);
  });

  test.each([
    ["an unknown peer id", () => createPeerId()],
    ["the sender itself", (self: string) => self],
  ])("rejects a signal to %s with bad-message", (_label, target) => {
    const { registry, peers } = roomOfThree();
    const [ada, bob, carol] = peers;
    registry.handleMessage(ada.connection, signalText(target(ada.id)));
    expect(ada.connection.sent).toEqual([error("bad-message")]);
    expect(bob.connection.sent).toEqual([]);
    expect(carol.connection.sent).toEqual([]);
  });

  test("rejects a signal from a connection that has not joined with not-joined", () => {
    const { registry, peers } = roomOfThree();
    const stranger = new FakeConnection();
    registry.handleMessage(stranger, signalText(peers[0].id));
    expect(stranger.sent).toEqual([error("not-joined")]);
    expect(stranger.closes).toEqual([]);
    for (const { connection } of peers) expect(connection.sent).toEqual([]);
  });
});

describe("leave and close", () => {
  test("leave announces peer-left to the rest and keeps the connection open but not joined", () => {
    const { registry, peers } = roomOfThree();
    const [ada, bob, carol] = peers;
    registry.handleMessage(ada.connection, LEAVE_TEXT);
    expect(bob.connection.sent).toEqual([{ type: "peer-left", id: ada.id }]);
    expect(carol.connection.sent).toEqual([{ type: "peer-left", id: ada.id }]);
    expect(ada.connection.sent).toEqual([]);
    expect(ada.connection.closes).toEqual([]);

    registry.handleMessage(ada.connection, signalText(bob.id));
    expect(ada.connection.sent).toEqual([error("not-joined")]);
    registry.handleMessage(bob.connection, signalText(ada.id));
    expect(bob.connection.sent).toEqual([{ type: "peer-left", id: ada.id }, error("bad-message")]);
  });

  test("a closed connection is announced as peer-left and can no longer be signaled", () => {
    const { registry, peers } = roomOfThree();
    const [ada, bob, carol] = peers;
    registry.handleClose(bob.connection);
    expect(ada.connection.take()).toEqual([{ type: "peer-left", id: bob.id }]);
    expect(carol.connection.take()).toEqual([{ type: "peer-left", id: bob.id }]);

    registry.handleMessage(ada.connection, signalText(bob.id));
    expect(ada.connection.sent).toEqual([error("bad-message")]);
    expect(bob.connection.sent).toEqual([]);
  });

  test("closing after leave announces nothing more", () => {
    const { registry, peers } = roomOfThree();
    const [ada, bob] = peers;
    registry.handleMessage(ada.connection, LEAVE_TEXT);
    bob.connection.take();
    registry.handleClose(ada.connection);
    expect(bob.connection.sent).toEqual([]);
  });

  test("a peer that left may join again with a new id", () => {
    const { registry, room, peers } = roomOfThree();
    const [ada, bob] = peers;
    registry.handleMessage(ada.connection, LEAVE_TEXT);
    bob.connection.take();
    registry.handleMessage(ada.connection, joinText(room, "Ada"));
    const [welcome] = ada.connection.sent;
    if (welcome?.type !== "welcome") throw new TypeError("expected a welcome");
    expect(welcome.self.id).not.toBe(ada.id);
    expect(bob.connection.sent).toEqual([{ type: "peer-joined", peer: welcome.self }]);
  });

  test("leave without a room is rejected with not-joined and keeps the connection open", () => {
    const registry = new RoomRegistry();
    const connection = new FakeConnection();
    registry.handleMessage(connection, LEAVE_TEXT);
    expect(connection.sent).toEqual([error("not-joined")]);
    expect(connection.closes).toEqual([]);
  });
});
