import { afterAll, describe, expect, test } from "bun:test";
import { createRoomId } from "@circle/protocol";
import page from "../../web/index.html";
import { startServer } from "../src/index.ts";
import { TEST_CONFIG } from "./support.ts";

const server = startServer(TEST_CONFIG, page);
afterAll(() => server.stop());

const get = (path: string): Promise<Response> => fetch(new URL(path, server.url));

describe("serving the web app", () => {
  test("GET / returns the app page", async () => {
    const response = await get("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toStartWith("text/html");
    expect(await response.text()).toContain('id="app"');
  });

  test("GET /r/<room id> returns the same page, whose bundled script loads", async () => {
    const response = await get(`/r/${createRoomId()}`);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('id="app"');
    const script = html.match(/<script[^>]+src="([^"]+)"/)?.[1];
    expect(script).toStartWith("/");
    expect((await get(script ?? "/missing")).status).toBe(200);
  });

  test("the page is served behind a proxy or tunnel whose Host is not localhost", async () => {
    const response = await fetch(new URL(`/r/${createRoomId()}`, server.url), {
      headers: { Host: "circle-demo.trycloudflare.com" },
    });
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('id="app"');
  });

  test("the signaling API still answers next to the page", async () => {
    expect((await get("/healthz")).status).toBe(200);
    expect((await get("/r/a/b")).status).toBe(404);
  });
});
