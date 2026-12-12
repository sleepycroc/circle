import { describe, expect, test } from "bun:test";
import { ConfigError, DEFAULT_ICE_SERVERS, loadConfig } from "../src/index.ts";

describe("loadConfig", () => {
  test("applies the defaults to an empty environment", () => {
    expect(loadConfig({})).toEqual({
      host: "0.0.0.0",
      port: 8080,
      roomCapacity: 10,
      iceServers: DEFAULT_ICE_SERVERS,
    });
  });

  test("reads every variable", () => {
    const iceServers = [
      { urls: ["turn:turn.example.test:3478"], username: "u", credential: "p" },
      { urls: "stun:stun.example.test" },
    ];
    expect(
      loadConfig({
        HOST: "127.0.0.1",
        PORT: "0",
        CIRCLE_ROOM_CAPACITY: "4",
        CIRCLE_ICE_SERVERS: JSON.stringify(iceServers),
        UNRELATED: "ignored",
      }),
    ).toEqual({ host: "127.0.0.1", port: 0, roomCapacity: 4, iceServers });
  });

  test.each([
    ["PORT", "65536"],
    ["PORT", "-1"],
    ["PORT", "80a"],
    ["PORT", ""],
    ["HOST", ""],
    ["CIRCLE_ROOM_CAPACITY", "0"],
    ["CIRCLE_ROOM_CAPACITY", "1.5"],
    ["CIRCLE_ICE_SERVERS", "not json"],
    ["CIRCLE_ICE_SERVERS", '{"urls":"stun:x"}'],
    ["CIRCLE_ICE_SERVERS", '[{"urls":[]}]'],
  ])("rejects %s=%p with a ConfigError naming it", (name, value) => {
    expect(() => loadConfig({ [name]: value })).toThrow(ConfigError);
    expect(() => loadConfig({ [name]: value })).toThrow(name);
  });
});
