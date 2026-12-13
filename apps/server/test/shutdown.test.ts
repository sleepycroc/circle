import { describe, expect, test } from "bun:test";
import { fileURLToPath } from "node:url";

const ENTRY = fileURLToPath(new URL("../src/main.ts", import.meta.url));
const WAIT_MS = 10_000;

function within<T>(promise: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${what}`)), WAIT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** Starts the real server entry on a free port and resolves once it printed its banner. */
async function startEntry() {
  const child = Bun.spawn([process.execPath, ENTRY], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
    stdout: "pipe",
    stderr: "inherit",
    stdin: "ignore",
  });
  const reader = child.stdout.getReader();
  const decoder = new TextDecoder();
  let output = "";
  const started = (async () => {
    while (!output.includes("Circle is running.")) {
      const { done, value } = await reader.read();
      if (done) throw new Error(`server exited before starting: ${output}`);
      output += decoder.decode(value);
    }
  })();
  try {
    await within(started, "the server banner");
  } catch (error) {
    child.kill("SIGKILL");
    throw error;
  }
  reader.releaseLock();
  return child;
}

describe("shutdown", () => {
  test.each(["SIGTERM", "SIGINT"] as const)("%s stops the server and exits 0", async (signal) => {
    const child = await startEntry();
    try {
      child.kill(signal);
      expect(await within(child.exited, `exit after ${signal}`)).toBe(0);
      expect(child.signalCode).toBeNull();
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
  });
});
