import { parseRoomId } from "@circle/protocol";
import type { RoomId } from "@circle/protocol";

/** Where a URL pathname leads inside the app. */
export type Route =
  | { readonly kind: "home" }
  | { readonly kind: "room"; readonly roomId: RoomId }
  | { readonly kind: "invalid-room" }
  | { readonly kind: "not-found" };

/** Path of the home page. */
export const HOME_PATH = "/";

const ROOM_SECTION = "/r";

/** Path of the page for `roomId`; this is the link people share. */
export function roomPath(roomId: RoomId): string {
  return `${ROOM_SECTION}/${roomId}`;
}

/**
 * Resolves a URL pathname to a route. One trailing slash is ignored, and anything under `/r`
 * that is not a well-formed room id is an invalid room link rather than an unknown page.
 */
export function parseRoute(pathname: string): Route {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (path === HOME_PATH || path === "") return { kind: "home" };
  if (path === ROOM_SECTION) return { kind: "invalid-room" };
  if (!path.startsWith(`${ROOM_SECTION}/`)) return { kind: "not-found" };
  const roomId = parseRoomId(path.slice(ROOM_SECTION.length + 1));
  return roomId === undefined ? { kind: "invalid-room" } : { kind: "room", roomId };
}
