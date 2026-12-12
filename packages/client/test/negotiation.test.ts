import { describe, expect, test } from "bun:test";
import { isPolite } from "../src/peer-link.ts";
import { createHarness, peer, settle, sortedPeerIds } from "./fakes.ts";

async function pairHarness(selfIsLower: boolean) {
  const harness = createHarness();
  const [lower, higher] = sortedPeerIds(2);
  if (lower === undefined || higher === undefined) throw new Error("missing ids");
  const [selfId, remoteId] = selfIsLower ? [lower, higher] : [higher, lower];
  await harness.session.join();
  harness.transport.deliver({
    type: "welcome",
    v: 1,
    self: peer(selfId, "Me"),
    peers: [peer(remoteId, "Remote")],
  });
  const connection = harness.connections[0];
  if (connection === undefined) throw new Error("no connection");
  return { ...harness, connection, remoteId };
}

const remoteOffer = { kind: "description", description: { type: "offer", sdp: "remote" } } as const;

describe("politeness", () => {
  test("is deterministic and opposite on the two sides of a pair", () => {
    for (let round = 0; round < 20; round += 1) {
      const [a, b] = sortedPeerIds(2);
      if (a === undefined || b === undefined) throw new Error("missing ids");
      expect(isPolite(a, b)).toBe(isPolite(a, b));
      expect(isPolite(a, b)).toBe(!isPolite(b, a));
    }
  });
});

describe("perfect negotiation", () => {
  test("negotiationneeded sends an offer to the peer", async () => {
    const { connection, remoteId, transport } = await pairHarness(true);
    connection.onnegotiationneeded?.(undefined);
    await settle();
    expect(transport.sent.at(-1)).toEqual({
      type: "signal",
      to: remoteId,
      data: { kind: "description", description: { type: "offer", sdp: "fake-offer" } },
    });
  });

  test("an offer without collision is answered", async () => {
    const { connection, remoteId, transport } = await pairHarness(false);
    transport.deliver({ type: "signal", from: remoteId, data: remoteOffer });
    await settle();
    expect(connection.remoteDescriptions).toEqual([{ type: "offer", sdp: "remote" }]);
    expect(transport.sent.at(-1)).toEqual({
      type: "signal",
      to: remoteId,
      data: { kind: "description", description: { type: "answer", sdp: "fake-answer" } },
    });
  });

  test("the impolite side ignores a colliding offer", async () => {
    const { connection, remoteId, transport } = await pairHarness(false);
    connection.onnegotiationneeded?.(undefined);
    await settle();
    transport.deliver({ type: "signal", from: remoteId, data: remoteOffer });
    await settle();
    expect(connection.remoteDescriptions).toEqual([]);
    expect(connection.signalingState).toBe("have-local-offer");
  });

  test("a candidate that arrives while the offer is still being applied waits for it", async () => {
    const { connection, remoteId, transport } = await pairHarness(false);
    const release = connection.holdNextRemoteDescription();
    const candidate = { candidate: "candidate:1 1 udp 1 10.0.0.1 9 typ host", sdpMid: "0" };
    transport.deliver({ type: "signal", from: remoteId, data: remoteOffer });
    transport.deliver({ type: "signal", from: remoteId, data: { kind: "candidate", candidate } });
    await settle();
    expect(connection.candidates).toEqual([]);
    release();
    await settle();
    expect(connection.remoteDescriptions).toEqual([{ type: "offer", sdp: "remote" }]);
    expect(connection.candidates).toEqual([
      expect.objectContaining({ candidate: candidate.candidate }),
    ]);
  });

  test("the polite side accepts a colliding offer and answers it", async () => {
    const { connection, remoteId, transport } = await pairHarness(true);
    connection.onnegotiationneeded?.(undefined);
    await settle();
    transport.deliver({ type: "signal", from: remoteId, data: remoteOffer });
    await settle();
    expect(connection.remoteDescriptions).toEqual([{ type: "offer", sdp: "remote" }]);
    expect(transport.sent.at(-1)).toEqual(
      expect.objectContaining({
        data: { kind: "description", description: { type: "answer", sdp: "fake-answer" } },
      }),
    );
  });
});
