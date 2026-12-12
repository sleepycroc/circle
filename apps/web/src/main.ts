import { createRoomId } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import { routeInApp } from "./dom.ts";
import { renderHome } from "./home-view.ts";
import { INVALID_LINK_NOTICE, NOT_FOUND_NOTICE } from "./notice-copy.ts";
import type { NoticeCopy } from "./notice-copy.ts";
import { homeAction, renderNotice } from "./notice-view.ts";
import { RoomPage } from "./room-page.ts";
import { HOME_PATH, parseRoute, roomPath } from "./route.ts";
import type { Route } from "./route.ts";
import { mountScreen } from "./screen.ts";

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`index.html has no #${id} element`);
  return element;
}

const root = requireElement("app");
let roomPage: RoomPage | undefined;

function goHome(): void {
  navigate(HOME_PATH);
}

/** A notice whose only way forward is the home page. */
function showDeadEnd(copy: NoticeCopy, focus: boolean): void {
  mountScreen(root, renderNotice(copy, [homeAction("primary", goHome)]), focus);
}

/** Replaces the current page with the one `route` names, ending any call the old page held. */
function show(route: Route, focus: boolean): void {
  roomPage?.dispose();
  roomPage = undefined;
  switch (route.kind) {
    case "home":
      mountScreen(
        root,
        renderHome(() => navigate(roomPath(createRoomId()))),
        focus,
      );
      return;
    case "room":
      roomPage = new RoomPage({
        root,
        roomId: route.roomId,
        onHome: goHome,
        focusOnMount: focus,
      });
      return;
    case "invalid-room":
      showDeadEnd(INVALID_LINK_NOTICE, focus);
      return;
    case "not-found":
      showDeadEnd(NOT_FOUND_NOTICE, focus);
      return;
    default:
      assertNever(route);
  }
}

function navigate(path: string): void {
  if (path !== window.location.pathname) window.history.pushState(null, "", path);
  show(parseRoute(path), true);
}

routeInApp(requireElement("wordmark"), goHome);
window.addEventListener("popstate", () => show(parseRoute(window.location.pathname), true));
show(parseRoute(window.location.pathname), false);
