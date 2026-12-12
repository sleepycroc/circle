import { afterAll, describe, expect, test } from "bun:test";
import { parseClientConfig } from "@circle/protocol";
import { startTestServer, TEST_CONFIG } from "./support.ts";

const server = startTestServer();
afterAll(() => server.stop());

const get = (path: string): Promise<Response> => fetch(new URL(path, server.url));

describe("HTTP routes", () => {
  test("GET /healthz answers 200 ok", async () => {
    const response = await get("/healthz");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("ok");
  });

  test("GET /api/config returns the configured ICE servers as a ClientConfig", async () => {
    const response = await get("/api/config");
    expect(response.status).toBe(200);
    expect(parseClientConfig(await response.text())).toEqual({
      ok: true,
      value: { iceServers: TEST_CONFIG.iceServers },
    });
  });

  test("an unknown path is 404", async () => {
    expect((await get("/nope")).status).toBe(404);
  });

  test("/ws without an upgrade is refused", async () => {
    expect((await get("/ws")).status).toBe(426);
  });
});
