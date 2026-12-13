import { describe, expect, test } from "bun:test";
import { classifyPlayError } from "../src/audio-playback.ts";

describe("classifyPlayError", () => {
  test("an autoplay refusal asks for a click instead of failing the call", () => {
    expect(classifyPlayError(new DOMException("needs a click", "NotAllowedError"))).toBe("blocked");
  });

  test("playback interrupted by a removed or replaced stream is not an error", () => {
    expect(classifyPlayError(new DOMException("replaced", "AbortError"))).toBe("interrupted");
  });

  test.each([new DOMException("no source", "NotSupportedError"), new Error("boom"), "boom"])(
    "anything else is unexpected: %p",
    (error) => {
      expect(classifyPlayError(error)).toBe("unexpected");
    },
  );
});
