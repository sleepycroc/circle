import { describe, expect, test } from "bun:test";
import { classifyMicError } from "../src/microphone.ts";

describe("classifyMicError", () => {
  test.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "not-found"],
    ["OverconstrainedError", "not-found"],
    ["NotReadableError", "in-use"],
    ["AbortError", "in-use"],
    ["InvalidStateError", "unavailable"],
  ] as const)("a %s refusal is reported as %s", (name, problem) => {
    expect(classifyMicError(new DOMException("refused", name))).toBe(problem);
  });
});
