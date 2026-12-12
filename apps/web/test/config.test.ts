import { describe, expect, test } from "bun:test";
import { loadClientConfig, signalingUrl } from "../src/config.ts";
import type { ConfigFetch } from "../src/config.ts";

const neverCancelled = new AbortController().signal;

/**
 * A server that answers only on the path the real server serves the config on, so a request to
 * any other path fails the test through its outcome.
 */
function serverAnswering(body: string, status = 200): ConfigFetch {
  return (path) =>
    Promise.resolve(
      path === "/api/config"
        ? new Response(body, { status })
        : new Response("not found", { status: 404 }),
    );
}

function failingWith(error: Error): ConfigFetch {
  return () => Promise.reject(error);
}

describe("loadClientConfig", () => {
  test("a valid answer is returned as the parsed config", async () => {
    const body = JSON.stringify({ iceServers: [{ urls: "stun:stun.example.org" }] });
    expect(await loadClientConfig(serverAnswering(body), neverCancelled)).toEqual({
      ok: true,
      value: { iceServers: [{ urls: "stun:stun.example.org" }] },
    });
  });

  test("an error status reads as bad-status", async () => {
    expect(await loadClientConfig(serverAnswering("down", 503), neverCancelled)).toEqual({
      ok: false,
      error: "bad-status",
    });
  });

  test.each(["not json", JSON.stringify({ iceServers: "none" })])(
    "an answer that is not a config (%s) reads as bad-config",
    async (body) => {
      expect(await loadClientConfig(serverAnswering(body), neverCancelled)).toEqual({
        ok: false,
        error: "bad-config",
      });
    },
  );

  test("a network failure reads as unreachable", async () => {
    const offline = failingWith(new TypeError("Failed to fetch"));
    expect(await loadClientConfig(offline, neverCancelled)).toEqual({
      ok: false,
      error: "unreachable",
    });
  });

  test("cancelling ends a request that would otherwise never answer", async () => {
    const cancel = new AbortController();
    const hangsUntilAborted: ConfigFetch = (_path, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener("abort", () => reject(init.signal.reason));
      });
    const pending = loadClientConfig(hangsUntilAborted, cancel.signal);
    cancel.abort();
    expect(await pending).toEqual({ ok: false, error: "unreachable" });
  });

  test("a failure that is not about the network is not reported as one", async () => {
    const broken = failingWith(new RangeError("unexpected"));
    const outcome = await loadClientConfig(broken, neverCancelled).then(
      (result) => result,
      (error: unknown) => error,
    );
    expect(outcome).toBeInstanceOf(RangeError);
  });
});

describe("signalingUrl", () => {
  test("a page served over HTTPS signals over a secure socket on the same host", () => {
    expect(signalingUrl({ protocol: "https:", host: "circle.example" })).toBe(
      "wss://circle.example/ws",
    );
  });

  test("a page served over HTTP keeps its port and signals over a plain socket", () => {
    expect(signalingUrl({ protocol: "http:", host: "localhost:3000" })).toBe(
      "ws://localhost:3000/ws",
    );
  });
});
