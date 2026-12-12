import { describe, expect, test } from "bun:test";
import { createRoomId } from "@circle/protocol";
import { HOME_PATH, parseRoute, roomPath } from "../src/route.ts";

const roomId = createRoomId();

describe("parseRoute", () => {
  test("the home path is the home page", () => {
    expect(parseRoute(HOME_PATH)).toEqual({ kind: "home" });
  });

  test("a link made by roomPath leads back to the same room", () => {
    expect(parseRoute(roomPath(roomId))).toEqual({ kind: "room", roomId });
  });

  test("one trailing slash does not change where a room link leads", () => {
    expect(parseRoute(`${roomPath(roomId)}/`)).toEqual({ kind: "room", roomId });
  });

  test.each([
    "/r",
    "/r/",
    "/r/too-short",
    `${roomPath(roomId)}x`,
    `${roomPath(roomId)}/chat`,
    `/r/${"!".repeat(22)}`,
  ])("%s is a broken room link, not an unknown page", (path) => {
    expect(parseRoute(path)).toEqual({ kind: "invalid-room" });
  });

  test.each(["/rooms", "/about", `/R/${roomId}`, `/room/${roomId}`])(
    "%s is not a page of the app",
    (path) => {
      expect(parseRoute(path)).toEqual({ kind: "not-found" });
    },
  );
});
