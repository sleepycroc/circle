import { describe, expect, test } from "bun:test";
import {
  createPeerId,
  createRoomId,
  MAX_MESSAGE_BYTES,
  parseChatMessage,
  parseClientConfig,
  parseClientMessage,
  parseDisplayName,
  parseRoomId,
  parseServerMessage,
  PROTOCOL_VERSION,
} from "../src/index.ts";
import type { DisplayName, SignalData } from "../src/index.ts";

const room = createRoomId();
const peer = createPeerId();
const json = (value: unknown): string => JSON.stringify(value);

function name(text: string): DisplayName {
  const parsed = parseDisplayName(text);
  if (parsed === undefined) throw new TypeError(`invalid test name: ${text}`);
  return parsed;
}

describe("room ids", () => {
  test("every created room id parses back to itself", () => {
    for (let i = 0; i < 200; i += 1) {
      const id = createRoomId();
      expect(parseRoomId(id)).toBe(id);
    }
  });

  test("created room ids are 22 characters and distinct", () => {
    const ids = new Set(Array.from({ length: 200 }, () => createRoomId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toHaveLength(22);
  });

  test.each(["", "short", "a".repeat(23), "a".repeat(21) + "!", "a".repeat(21) + "/"])(
    "rejects malformed room id %p",
    (text) => {
      expect(parseRoomId(text)).toBeUndefined();
    },
  );
});

describe("display names", () => {
  test("trims surrounding whitespace", () => {
    expect(parseDisplayName("  Ada  ")).toBe(name("Ada"));
    expect(String(parseDisplayName("  Ada  "))).toBe("Ada");
  });

  test.each([
    "",
    "   ",
    "x".repeat(33),
    "bad\u0000name",
    "line\nbreak",
    "zero\u200Bwidth",
    "rtl\u202Eoverride",
  ])("rejects %p", (text) => {
    expect(parseDisplayName(text)).toBeUndefined();
  });

  test("accepts 32 characters", () => {
    expect(parseDisplayName("x".repeat(32))).toBeDefined();
  });
});

describe("parseClientMessage", () => {
  test("accepts a join", () => {
    const result = parseClientMessage(
      json({ type: "join", v: PROTOCOL_VERSION, room, name: " Ada " }),
    );
    expect(result).toEqual({
      ok: true,
      value: { type: "join", v: PROTOCOL_VERSION, room, name: name("Ada") },
    });
  });

  test("rejects a join from another protocol version as version-mismatch", () => {
    const result = parseClientMessage(json({ type: "join", v: PROTOCOL_VERSION + 1, invite: "x" }));
    expect(result).toEqual({ ok: false, error: "version-mismatch" });
  });

  test("rejects a join with a malformed room id as bad-room", () => {
    const result = parseClientMessage(json({ type: "join", v: 1, room: "nope", name: "Ada" }));
    expect(result).toEqual({ ok: false, error: "bad-room" });
  });

  test("rejects a join with an invalid name as bad-message", () => {
    const result = parseClientMessage(json({ type: "join", v: 1, room, name: "" }));
    expect(result).toEqual({ ok: false, error: "bad-message" });
  });

  const signals: readonly (readonly [string, SignalData])[] = [
    ["an offer", { kind: "description", description: { type: "offer", sdp: "v=0" } }],
    ["an answer", { kind: "description", description: { type: "answer", sdp: "v=0" } }],
    ["a rollback without sdp", { kind: "description", description: { type: "rollback" } }],
    [
      "an ICE candidate",
      {
        kind: "candidate",
        candidate: {
          candidate: "candidate:1 1 udp 1 10.0.0.1 9 typ host",
          sdpMid: "0",
          sdpMLineIndex: 0,
        },
      },
    ],
    ["end-of-candidates", { kind: "candidate", candidate: null }],
  ];

  test.each(signals)("accepts a signal carrying %s", (_label, data) => {
    expect(parseClientMessage(json({ type: "signal", to: peer, data }))).toEqual({
      ok: true,
      value: { type: "signal", to: peer, data },
    });
  });

  test("rejects a description with an unknown type", () => {
    const data = { kind: "description", description: { type: "hello", sdp: "v=0" } };
    expect(parseClientMessage(json({ type: "signal", to: peer, data })).ok).toBe(false);
  });

  test("accepts a leave", () => {
    expect(parseClientMessage(json({ type: "leave" }))).toEqual({
      ok: true,
      value: { type: "leave" },
    });
  });

  test.each([
    ["not json", "{"],
    ["unknown type", json({ type: "shout" })],
    [
      "signal to a malformed peer id",
      json({ type: "signal", to: "x", data: { kind: "candidate", candidate: null } }),
    ],
    ["signal with unknown data kind", json({ type: "signal", to: peer, data: { kind: "magic" } })],
    ["non-object", json(42)],
  ])("rejects %s as bad-message", (_label, text) => {
    expect(parseClientMessage(text)).toEqual({ ok: false, error: "bad-message" });
  });

  test("rejects a message larger than MAX_MESSAGE_BYTES", () => {
    const sdp = "x".repeat(MAX_MESSAGE_BYTES);
    const text = json({
      type: "signal",
      to: peer,
      data: { kind: "description", description: { type: "offer", sdp } },
    });
    expect(parseClientMessage(text)).toEqual({ ok: false, error: "bad-message" });
  });
});

describe("parseServerMessage", () => {
  test("accepts a welcome with existing peers", () => {
    const self = { id: peer, name: name("Ada") };
    const other = { id: createPeerId(), name: name("Bo") };
    const result = parseServerMessage(json({ type: "welcome", v: 1, self, peers: [other] }));
    expect(result).toEqual({ ok: true, value: { type: "welcome", v: 1, self, peers: [other] } });
  });

  test("accepts every error code and rejects an unknown one", () => {
    for (const code of ["bad-message", "bad-room", "room-full", "not-joined", "version-mismatch"]) {
      expect(parseServerMessage(json({ type: "error", code, message: "m" })).ok).toBe(true);
    }
    expect(parseServerMessage(json({ type: "error", code: "teapot", message: "m" })).ok).toBe(
      false,
    );
  });

  test("rejects a welcome whose peer list holds a malformed peer", () => {
    const self = { id: peer, name: "Ada" };
    const peers = [{ id: "x", name: "Bo" }];
    expect(parseServerMessage(json({ type: "welcome", v: 1, self, peers })).ok).toBe(false);
  });

  test("accepts a peer-joined and rejects one with an empty name", () => {
    const joined = { type: "peer-joined", peer: { id: peer, name: name("Bo") } } as const;
    expect(parseServerMessage(json(joined))).toEqual({ ok: true, value: joined });
    const nameless = { type: "peer-joined", peer: { id: peer, name: "" } };
    expect(parseServerMessage(json(nameless)).ok).toBe(false);
  });

  test("accepts a relayed signal and rejects one without a valid sender", () => {
    const data: SignalData = {
      kind: "candidate",
      candidate: { candidate: "candidate:1 1 udp 1 10.0.0.1 9 typ host" },
    };
    expect(parseServerMessage(json({ type: "signal", from: peer, data }))).toEqual({
      ok: true,
      value: { type: "signal", from: peer, data },
    });
    expect(parseServerMessage(json({ type: "signal", from: "nobody", data })).ok).toBe(false);
  });

  test("rejects a peer-left without a valid id", () => {
    expect(parseServerMessage(json({ type: "peer-left", id: 3 })).ok).toBe(false);
  });
});

describe("parseChatMessage", () => {
  const valid = { type: "chat", id: "m1", text: "hello", sentAt: 1_700_000_000_000 } as const;

  test("accepts a valid chat message", () => {
    expect(parseChatMessage(json(valid))).toEqual({ ok: true, value: valid });
  });

  test.each([
    ["empty text", { ...valid, text: "" }],
    ["text over 2000 characters", { ...valid, text: "x".repeat(2001) }],
    ["negative timestamp", { ...valid, sentAt: -1 }],
    ["missing id", { type: "chat", text: "hi", sentAt: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(parseChatMessage(json(value)).ok).toBe(false);
  });
});

describe("parseClientConfig", () => {
  test("accepts STUN and TURN servers", () => {
    const config = {
      iceServers: [
        { urls: "stun:stun.example.org:3478" },
        { urls: ["turn:turn.example.org:3478"], username: "u", credential: "c" },
      ],
    };
    expect(parseClientConfig(json(config))).toEqual({ ok: true, value: config });
  });

  test.each([
    ["a bare array", json([{ urls: "stun:x" }])],
    ["a server without urls", json({ iceServers: [{}] })],
    ["empty urls", json({ iceServers: [{ urls: [] }] })],
  ])("rejects %s", (_label, text) => {
    expect(parseClientConfig(text)).toEqual({ ok: false, error: "bad-config" });
  });
});
