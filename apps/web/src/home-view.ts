import { button, el } from "./dom.ts";
import type { Screen } from "./screen.ts";

const TITLE = "Start a voice room";

/** The home page: what a room is, and the one action that makes one. */
export function renderHome(onCreateRoom: () => void): Screen {
  const heading = el("h1", { className: "display", text: TITLE, attrs: { tabindex: "-1" } });
  const create = button({
    variant: "primary",
    face: { label: "Create room" },
    testId: "create-room",
  });
  create.addEventListener("click", onCreateRoom);
  const element = el("section", { className: "cover" }, [
    el("div", { className: "cover__body" }, [
      heading,
      el("p", {
        className: "prose",
        text: "Create a room, then share its link. Anyone who opens the link can join the call.",
      }),
      el("div", { className: "actions" }, [create]),
    ]),
  ]);
  return { element, title: TITLE, heading };
}
