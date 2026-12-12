import { button, el, navLink } from "./dom.ts";
import type { NoticeCopy, NoticeFix } from "./notice-copy.ts";
import { HOME_PATH } from "./route.ts";
import type { Screen } from "./screen.ts";

/** The link home. It is the primary action only on a notice that offers no other fix. */
export function homeAction(emphasis: "primary" | "secondary", onHome: () => void): HTMLElement {
  const label = emphasis === "primary" ? "Go to home" : "Home";
  return navLink({ label, path: HOME_PATH, variant: emphasis, testId: "home-link" }, onHome);
}

/** The button that runs a notice's fix. */
export function fixAction(fix: NoticeFix, onFix: () => void): HTMLElement {
  const node = button({ variant: "primary", face: { label: fix.label }, testId: "notice-action" });
  node.addEventListener("click", onFix);
  return node;
}

/** A full-screen notice: what happened, why, and the actions the caller offers. */
export function renderNotice(copy: NoticeCopy, actions: readonly HTMLElement[]): Screen {
  const heading = el("h1", { className: "title", text: copy.title, attrs: { tabindex: "-1" } });
  const element = el("section", { className: "cover", testId: "notice" }, [
    el("div", { className: "cover__body" }, [
      heading,
      el("p", { className: "prose", text: copy.body, testId: "notice-body" }),
      el("div", { className: "actions" }, actions),
    ]),
  ]);
  return { element, title: copy.title, heading };
}
