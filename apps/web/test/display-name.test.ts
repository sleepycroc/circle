import { describe, expect, test } from "bun:test";
import { MAX_DISPLAY_NAME_LENGTH } from "@circle/protocol";
import type { DisplayName } from "@circle/protocol";
import { checkDisplayName, readSavedName, saveName } from "../src/display-name.ts";

function accepted(text: string): DisplayName {
  const check = checkDisplayName(text);
  if (!check.ok) throw new TypeError(`test name was refused: ${text}`);
  return check.name;
}

/** In-memory stand-in for the two Storage methods the app uses. */
function memoryStore(): Pick<Storage, "getItem" | "setItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

describe("checkDisplayName", () => {
  test("a name with surrounding spaces is accepted without them", () => {
    expect(checkDisplayName("  Mina  ")).toEqual({ ok: true, name: accepted("Mina") });
  });

  test.each(["", "   ", "\t\n"])("%j is refused as empty", (text) => {
    expect(checkDisplayName(text)).toEqual({ ok: false, problem: "empty" });
  });

  test("a name exactly at the length limit is accepted", () => {
    expect(checkDisplayName("a".repeat(MAX_DISPLAY_NAME_LENGTH)).ok).toBe(true);
  });

  test("a name one character over the limit is refused as too long", () => {
    expect(checkDisplayName("a".repeat(MAX_DISPLAY_NAME_LENGTH + 1))).toEqual({
      ok: false,
      problem: "too-long",
    });
  });

  test("a name with an invisible format character is refused for its characters", () => {
    expect(checkDisplayName("Mi\u200Bna")).toEqual({ ok: false, problem: "invalid-characters" });
  });
});

describe("remembered name", () => {
  test("a saved name is read back on the next visit", () => {
    const store = memoryStore();
    saveName(() => store, accepted("Mina"));
    expect(readSavedName(() => store)).toBe("Mina");
  });

  test("nothing saved reads as an empty name", () => {
    expect(readSavedName(memoryStore)).toBe("");
  });

  test("a browser that blocks storage reads as an empty name instead of failing", () => {
    const blocked = (): never => {
      throw new DOMException("storage is blocked", "SecurityError");
    };
    expect(readSavedName(blocked)).toBe("");
  });

  test("a full store does not stop the name from being used", () => {
    const full = (): never => {
      throw new DOMException("storage is full", "QuotaExceededError");
    };
    expect(() => saveName(full, accepted("Mina"))).not.toThrow();
  });

  test("a failure that is not about storage is not hidden", () => {
    const broken = (): never => {
      throw new RangeError("unexpected");
    };
    expect(() => readSavedName(broken)).toThrow(RangeError);
  });
});
