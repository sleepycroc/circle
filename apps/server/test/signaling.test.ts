import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { createRoomId, MAX_MESSAGE_BYTES } from "@circle/protocol";
import { POLICY_VIOLATION_CLOSE_CODE } from "@circle/room";
import { UNSUPPORTED_DATA_CLOSE_CODE } from "../src/index.ts";
import { displayName, SIGNAL_DATA, startTestServer, TestClient } from "./support.ts";

const server = startTestServer();
const clients: TestClient[] = [];
afterEach(() => {
  for (const client of clients.splice(0)) client.close();
});
afterAll(() => server.stop());

async function connect(target = server): Promise<TestClient> {
  const client = await TestClient.connect(target);
  clients.push(client);
  return client;
}

describe("signaling over /ws", () => {
  test("two peers join, relay a signal, and leave; another room hears nothing", async () => {
    const room = createRoomId();
    const [a, b, c] = [await connect(), await connect(), await connect()];
    const aId = await a.join(room, "Alice");
    const bId = await b.join(room, "Bob");
    await c.join(createRoomId(), "Carol");
    expect(await a.next()).toEqual({
      type: "peer-joined",
      peer: { id: bId, name: displayName("Bob") },
    });

    a.sendJson({ type: "signal", to: bId, data: SIGNAL_DATA });
    expect(await b.next()).toEqual({ type: "signal", from: aId, data: SIGNAL_DATA });

    a.sendJson({ type: "leave" });
    expect(await b.next()).toEqual({ type: "peer-left", id: aId });

    // A round trip on C's own socket flushes anything the server sent C before it.
    c.send("not json");
    expect(await c.next()).toMatchObject({ type: "error", code: "bad-message" });
  });

  test("a peer whose socket closes is announced as left", async () => {
    const room = createRoomId();
    const [a, b] = [await connect(), await connect()];
    const aId = await a.join(room, "Alice");
    await b.join(room, "Bob");
    a.close();
    expect(await b.next()).toEqual({ type: "peer-left", id: aId });
  });

  test("malformed text is a bad-message and keeps the socket open", async () => {
    const client = await connect();
    client.send("{");
    expect(await client.next()).toMatchObject({ type: "error", code: "bad-message" });
    await client.join(createRoomId(), "Still here");
  });

  test("a malformed room id is a bad-room", async () => {
    const client = await connect();
    client.sendJson({ type: "join", v: 1, room: "not-a-room", name: "Alice" });
    expect(await client.next()).toMatchObject({ type: "error", code: "bad-room" });
  });

  test("a full room answers room-full and closes the socket", async () => {
    const small = startTestServer({ roomCapacity: 1 });
    try {
      const room = createRoomId();
      const [a, b] = [await connect(small), await connect(small)];
      await a.join(room, "Alice");
      b.sendJson({ type: "join", v: 1, room, name: "Bob" });
      expect(await b.next()).toMatchObject({ type: "error", code: "room-full" });
      expect((await b.closed()).code).toBe(POLICY_VIOLATION_CLOSE_CODE);
    } finally {
      await small.stop();
    }
  });

  test("a binary frame closes the socket with 1003", async () => {
    const client = await connect();
    client.send(new Uint8Array([1, 2, 3]));
    expect((await client.closed()).code).toBe(UNSUPPORTED_DATA_CLOSE_CODE);
  });

  test("a message at the size limit is processed; one byte over closes the socket", async () => {
    const atLimit = await connect();
    atLimit.send("x".repeat(MAX_MESSAGE_BYTES));
    expect(await atLimit.next()).toMatchObject({ type: "error", code: "bad-message" });

    const overLimit = await connect();
    overLimit.send("x".repeat(MAX_MESSAGE_BYTES + 1));
    expect((await overLimit.closed()).wasClean).toBe(false);
  });
});
