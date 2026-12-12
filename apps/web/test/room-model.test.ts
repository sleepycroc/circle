import { describe, expect, test } from "bun:test";
import type { CallState, Participant } from "@circle/client";
import { createPeerId, parseDisplayName } from "@circle/protocol";
import type { Peer } from "@circle/protocol";
import { chatTimestamp, connectionLabel, personRows } from "../src/room-model.ts";

function peer(text: string): Peer {
  const name = parseDisplayName(text);
  if (name === undefined) throw new TypeError(`invalid test name: ${text}`);
  return { id: createPeerId(), name };
}

function participant(text: string, connectionState: RTCPeerConnectionState): Participant {
  return { ...peer(text), connectionState, stream: undefined };
}

function joined(overrides: Partial<CallState>): CallState {
  return {
    status: { kind: "joined" },
    self: undefined,
    participants: [],
    chat: [],
    muted: false,
    lastError: undefined,
    ...overrides,
  };
}

describe("personRows", () => {
  test("the viewer is listed first, ahead of everyone already in the room", () => {
    const self = peer("Mina");
    const ana = participant("Ana", "connected");
    const rows = personRows(joined({ self, participants: [ana] }));
    expect(rows.map((row) => [row.id, row.isSelf])).toEqual([
      [self.id, true],
      [ana.id, false],
    ]);
  });

  test("the viewer's row has no peer connection state, and a peer's row has its own", () => {
    const rows = personRows(
      joined({ self: peer("Mina"), participants: [participant("Ana", "connecting")] }),
    );
    expect(rows.map((row) => row.state)).toEqual(["self", "connecting"]);
  });

  test("muting marks only the viewer's row", () => {
    const rows = personRows(
      joined({ self: peer("Mina"), participants: [participant("Ana", "connected")], muted: true }),
    );
    expect(rows.map((row) => row.muted)).toEqual([true, false]);
  });

  test("before the server names the viewer, only the others are listed", () => {
    const ana = participant("Ana", "new");
    expect(personRows(joined({ participants: [ana] })).map((row) => row.id)).toEqual([ana.id]);
  });
});

describe("connectionLabel", () => {
  test.each([
    ["new", "warning"],
    ["connecting", "warning"],
    ["connected", "success"],
    ["disconnected", "warning"],
    ["failed", "danger"],
    ["closed", "quiet"],
  ] as const)("a %s connection takes the %s tone", (state, tone) => {
    expect(connectionLabel(state).tone).toBe(tone);
  });

  test("a working connection and a failed one are worded differently, not only coloured", () => {
    expect(connectionLabel("connected").label).not.toBe(connectionLabel("failed").label);
  });
});

describe("chatTimestamp", () => {
  const utcClock = new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });

  test("a send time is given in the clock's zone and as an ISO instant", () => {
    expect(chatTimestamp(Date.UTC(2026, 0, 2, 6, 42), utcClock)).toEqual({
      text: "06:42",
      iso: "2026-01-02T06:42:00.000Z",
    });
  });

  test("a send time no date can hold yields no timestamp instead of throwing", () => {
    expect(chatTimestamp(Number.MAX_SAFE_INTEGER, utcClock)).toBeUndefined();
  });
});
