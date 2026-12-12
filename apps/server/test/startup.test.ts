import { describe, expect, test } from "bun:test";
import { ServerStartError } from "../src/index.ts";
import { startTestServer } from "./support.ts";

describe("startServer", () => {
  test("a port that is already in use throws ServerStartError naming the address", async () => {
    const first = startTestServer();
    try {
      expect(() => startTestServer({ port: first.port })).toThrow(ServerStartError);
      expect(() => startTestServer({ port: first.port })).toThrow(`127.0.0.1:${first.port}`);
    } finally {
      await first.stop();
    }
  });
});
