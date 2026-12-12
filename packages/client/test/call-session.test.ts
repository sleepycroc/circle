import { describe, expect, test } from "bun:test";
import type { CallState } from "../src/state.ts";
import { createHarness, peer, settle, sortedPeerIds } from "./fakes.ts";

async function joinedHarness(peerCount: number, trackCount = 1) {
  const harness = createHarness(trackCount);
  const [selfId, ...peerIds] = sortedPeerIds(peerCount + 1);
  if (selfId === undefined) throw new Error("no self id");
  const peers = peerIds.map((id, index) => peer(id, `Peer ${index}`));
  await harness.session.join();
  harness.transport.deliver({ type: "welcome", v: 1, self: peer(selfId, "Me"), peers });
  return { ...harness, selfId, peers };
}

function recordStates(harness: ReturnType<typeof createHarness>): CallState[] {
  const states: CallState[] = [];
  harness.session.subscribe((state) => states.push(state));
  return states;
}

describe("CallSession membership", () => {
  test("join sends a versioned join and waits in connecting", async () => {
    const harness = createHarness();
    await harness.session.join();
    expect(harness.transport.sent).toEqual([
      expect.objectContaining({ type: "join", v: 1, name: "Me" }),
    ]);
    expect(harness.session.getState().status).toEqual({ kind: "connecting" });
  });

  test("welcome creates exactly one peer connection per existing peer", async () => {
    const { connections, peers, session, tracks } = await joinedHarness(2);
    expect(connections).toHaveLength(2);
    expect(session.getState().status).toEqual({ kind: "joined" });
    expect(session.getState().participants.map((p) => p.id)).toEqual(peers.map((p) => p.id));
    for (const connection of connections) {
      expect(connection.config.iceServers).toEqual([{ urls: "stun:stun.example.org" }]);
      expect(connection.tracks).toEqual(tracks);
      expect(connection.channels).toEqual([{ label: "chat", init: { negotiated: true, id: 0 } }]);
    }
  });

  test("peer-joined adds a participant with its own connection", async () => {
    const { connections, session, transport } = await joinedHarness(1);
    const [newcomerId] = sortedPeerIds(1);
    if (newcomerId === undefined) throw new Error("no id");
    transport.deliver({ type: "peer-joined", peer: peer(newcomerId, "Newcomer") });
    expect(connections).toHaveLength(2);
    expect(session.getState().participants.map((p) => String(p.name))).toEqual([
      "Peer 0",
      "Newcomer",
    ]);
  });

  test("peer-left removes the participant and closes only its connection", async () => {
    const { connections, peers, session, transport } = await joinedHarness(2);
    const [leaving, staying] = peers;
    if (leaving === undefined || staying === undefined) throw new Error("missing peers");
    transport.deliver({ type: "peer-left", id: leaving.id });
    expect(connections.map((c) => c.closed)).toEqual([true, false]);
    expect(connections[0]?.channel.readyState).toBe("closed");
    expect(session.getState().participants.map((p) => p.id)).toEqual([staying.id]);
  });
});

describe("CallSession signaling", () => {
  test("an incoming signal reaches only the addressed peer's connection", async () => {
    const { connections, peers, transport } = await joinedHarness(2);
    const target = peers[1];
    if (target === undefined) throw new Error("missing peer");
    transport.deliver({
      type: "signal",
      from: target.id,
      data: { kind: "candidate", candidate: { candidate: "candidate:1", sdpMid: "0" } },
    });
    await settle();
    expect(connections[0]?.candidates).toEqual([]);
    expect(connections[1]?.candidates).toEqual([
      { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: null, usernameFragment: null },
    ]);
  });

  test("local ICE candidates are relayed to their peer, null as end-of-candidates", async () => {
    const { connections, peers, transport } = await joinedHarness(1);
    const [remote] = peers;
    if (remote === undefined) throw new Error("missing peer");
    connections[0]?.onicecandidate?.({ candidate: null });
    expect(transport.sent.at(-1)).toEqual({
      type: "signal",
      to: remote.id,
      data: { kind: "candidate", candidate: null },
    });
  });
});

describe("CallSession chat", () => {
  test("a valid chat message is logged with its sender", async () => {
    const { connections, peers, session } = await joinedHarness(1);
    const [sender] = peers;
    if (sender === undefined) throw new Error("missing peer");
    const message = { type: "chat", id: "m1", text: "hello", sentAt: 5 };
    connections[0]?.channel.receive(JSON.stringify(message));
    expect(session.getState().chat).toEqual([{ id: "m1", sender, text: "hello", sentAt: 5 }]);
  });

  test("an invalid chat message is dropped and does not reach subscribers", async () => {
    const harness = await joinedHarness(1);
    const states = recordStates(harness);
    const channel = harness.connections[0]?.channel;
    channel?.receive("not json");
    channel?.receive(JSON.stringify({ type: "chat", id: "m1", text: "", sentAt: 1 }));
    channel?.receive(new ArrayBuffer(4));
    expect(states).toHaveLength(1);
    expect(harness.session.getState().chat).toEqual([]);
  });

  test("sendChat trims, sends to every open channel and logs it as self", async () => {
    const { connections, selfId, session } = await joinedHarness(2);
    const result = session.sendChat("  hi there ");
    expect(result).toEqual({ ok: true, entry: expect.objectContaining({ text: "hi there" }) });
    for (const connection of connections) {
      expect(connection.channel.sent.map((text) => JSON.parse(text).text)).toEqual(["hi there"]);
    }
    expect(session.getState().chat.map((entry) => entry.sender.id)).toEqual([selfId]);
    expect(session.sendChat("   ")).toEqual({ ok: false, error: "empty" });
  });

  test("a message sent while a peer's channel is still opening reaches it once the channel opens", async () => {
    const { connections, session } = await joinedHarness(1);
    const [connection] = connections;
    if (connection === undefined) throw new Error("no connection");
    connection.channel.readyState = "connecting";
    session.sendChat("early");
    expect(connection.channel.sent).toEqual([]);
    connection.channel.open();
    expect(connection.channel.sent.map((text) => JSON.parse(text).text)).toEqual(["early"]);
  });
});

describe("CallSession controls", () => {
  test("mute disables every local audio track and unmute restores them", async () => {
    const { session, tracks } = await joinedHarness(1, 2);
    session.setMuted(true);
    expect(tracks.map((t) => t.enabled)).toEqual([false, false]);
    expect(session.getState().muted).toBe(true);
    session.setMuted(false);
    expect(tracks.map((t) => t.enabled)).toEqual([true, true]);
    expect(session.getState().muted).toBe(false);
  });

  test("leave closes every connection and the transport", async () => {
    const { connections, session, transport } = await joinedHarness(3);
    session.leave();
    expect(transport.sent.at(-1)).toEqual({ type: "leave" });
    expect(connections.map((c) => c.closed)).toEqual([true, true, true]);
    expect(transport.closed).toBe(true);
    expect(session.getState().status).toEqual({ kind: "left" });
    expect(session.getState().participants).toEqual([]);
  });

  test("a closing server error fails the session with its code", async () => {
    const { connections, session, transport } = await joinedHarness(1);
    transport.deliver({ type: "error", code: "room-full", message: "full" });
    expect(session.getState().status).toEqual({
      kind: "failed",
      failure: { cause: "server-error", code: "room-full" },
    });
    expect(connections[0]?.closed).toBe(true);
  });

  test("a non-closing server error while joined is reported and the call goes on", async () => {
    const { session, transport } = await joinedHarness(1);
    transport.deliver({ type: "error", code: "bad-message", message: "bad" });
    expect(session.getState().status).toEqual({ kind: "joined" });
    expect(session.getState().lastError).toBe("bad-message");
  });

  test("an unexpected transport close fails the session", async () => {
    const { session, transport } = await joinedHarness(1);
    transport.dropConnection();
    expect(session.getState().status).toEqual({
      kind: "failed",
      failure: { cause: "transport-closed" },
    });
  });
});
