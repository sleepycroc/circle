import { describe, expect, test } from "bun:test";
import {
  describeConfigError,
  describeFailure,
  describeMicProblem,
  INVALID_LINK_NOTICE,
} from "../src/notice-copy.ts";

const roomFull = describeFailure({ cause: "server-error", code: "room-full" });
const outdated = describeFailure({ cause: "server-error", code: "version-mismatch" });
const connectionLost = describeFailure({ cause: "transport-closed" });
const neverConnected = describeFailure({ cause: "connect-failed", error: new Error("refused") });

describe("describeFailure", () => {
  test("an outdated page is told to reload, because rejoining cannot help", () => {
    expect(outdated.fix?.kind).toBe("reload");
  });

  test("a full room can be tried again", () => {
    expect(roomFull.fix?.kind).toBe("rejoin");
  });

  test("a room id the server rejects is shown as the invalid link notice", () => {
    expect(describeFailure({ cause: "server-error", code: "bad-room" })).toBe(INVALID_LINK_NOTICE);
  });

  test("losing the connection and never getting one are the same state with the same fix", () => {
    expect(neverConnected.title).toBe(connectionLost.title);
    expect([connectionLost.fix?.kind, neverConnected.fix?.kind]).toEqual(["rejoin", "rejoin"]);
  });

  test("a full room, an outdated page, and a lost connection are three different states", () => {
    const titles = new Set([roomFull.title, outdated.title, connectionLost.title]);
    expect(titles.size).toBe(3);
  });
});

describe("describeMicProblem", () => {
  test("an insecure page offers no retry, because asking again cannot succeed", () => {
    expect(describeMicProblem("insecure-context").fix).toBeUndefined();
  });

  test.each(["denied", "not-found", "in-use", "unavailable"] as const)(
    "a %s microphone can be tried again",
    (problem) => {
      expect(describeMicProblem(problem).fix?.kind).toBe("rejoin");
    },
  );
});

describe("describeConfigError", () => {
  test.each(["unreachable", "bad-status", "bad-config"] as const)(
    "a %s config load can be retried",
    (error) => {
      expect(describeConfigError(error).fix?.kind).toBe("rejoin");
    },
  );

  test("an unreachable server and an unusable answer are explained differently", () => {
    expect(describeConfigError("unreachable").body).not.toBe(
      describeConfigError("bad-config").body,
    );
  });
});
