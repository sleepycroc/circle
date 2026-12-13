import { afterEach, describe, expect, spyOn, test } from "bun:test";
import type { SignalData } from "@circle/protocol";
import { PeerLink } from "../src/peer-link.ts";
import { FakeAudioStream, FakePeerConnection, settle } from "./fakes.ts";

function createLink(failure: (error: unknown) => void) {
  const connection = new FakePeerConnection({});
  const signals: SignalData[] = [];
  const link = new PeerLink({
    connection,
    polite: true,
    localStream: new FakeAudioStream([]),
    events: {
      signal: (data) => signals.push(data),
      chat: () => undefined,
      connectionState: () => undefined,
      stream: () => undefined,
      failure,
    },
  });
  return { connection, signals, link };
}

const reportError = spyOn(globalThis, "reportError");

afterEach(() => {
  reportError.mockReset();
});

describe("negotiation queue", () => {
  test("a throwing failure handler is reported and later steps still run", async () => {
    reportError.mockImplementation(() => undefined);
    const handlerError = new Error("failure handler broke");
    const { connection, signals, link } = createLink(() => {
      throw handlerError;
    });
    connection.failNextCandidate(new Error("bad candidate"));
    link.receive({ kind: "candidate", candidate: { candidate: "candidate:1", sdpMid: "0" } });
    link.receive({ kind: "description", description: { type: "offer", sdp: "remote" } });
    await settle();
    expect(reportError.mock.calls).toEqual([[handlerError]]);
    expect(connection.remoteDescriptions).toEqual([{ type: "offer", sdp: "remote" }]);
    expect(signals.at(-1)).toEqual({
      kind: "description",
      description: { type: "answer", sdp: "fake-answer" },
    });
  });
});

describe("held chat", () => {
  test("is dropped when the channel closes without opening", () => {
    const { connection, link } = createLink(() => undefined);
    connection.channel.readyState = "connecting";
    expect(link.sendChat("hello")).toBe(true);
    connection.channel.closeRemotely();
    // A stray open event after the close must find nothing left to send.
    connection.channel.open();
    expect(connection.channel.sent).toEqual([]);
  });
});
