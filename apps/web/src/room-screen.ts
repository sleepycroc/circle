import type { CallState, SendChatResult } from "@circle/client";
import { createChatPanel } from "./chat-panel.ts";
import { button, el, showAltFace } from "./dom.ts";
import { personItem } from "./people-list.ts";
import { personRows, roomStatusLine } from "./room-model.ts";
import type { Screen } from "./screen.ts";

const TITLE = "Voice room";

/** How long the copy button says "Copied" before it offers copying again. */
const COPIED_NOTICE_MS = 2000;

/** What the joined room reports. */
export interface RoomHandlers {
  readonly onToggleMute: () => void;
  readonly onLeave: () => void;
  /** Copies the room link; resolves false when the browser refused, and the link is shown instead. */
  readonly onCopyLink: () => Promise<boolean>;
  readonly onEnableAudio: () => void;
  readonly onSendChat: (text: string) => SendChatResult;
}

/** The joined room: who is here, the call controls, and the chat. */
export interface RoomScreen extends Screen {
  update(state: CallState): void;
  /** Shows or hides the notice that the browser refused to play audio. */
  setAudioBlocked(blocked: boolean): void;
  dispose(): void;
}

function audioNotice(onEnableAudio: () => void): HTMLElement {
  const enable = button({
    variant: "secondary",
    face: { label: "Click to enable audio" },
    testId: "enable-audio",
  });
  enable.addEventListener("click", onEnableAudio);
  const notice = el("div", { className: "audio-notice", attrs: { role: "alert" } }, [
    el("p", { text: "Your browser blocked audio, so you can't hear the room yet." }),
    enable,
  ]);
  notice.hidden = true;
  return notice;
}

/** The room link as selectable text, for when the clipboard cannot be written. */
function shareFallback(roomLink: string): { readonly element: HTMLElement; reveal(): void } {
  const field = el("input", {
    className: "field__input",
    testId: "room-link",
    attrs: { id: "room-link", type: "text", readonly: "" },
  });
  field.value = roomLink;
  const element = el("div", { className: "field share" }, [
    el("label", { className: "field__label", text: "Room link", attrs: { for: "room-link" } }),
    field,
    el("p", {
      className: "hint",
      text: "Copying didn't work here. The link is selected, so copy it from the keyboard or the menu.",
    }),
  ]);
  element.hidden = true;
  return {
    element,
    reveal() {
      element.hidden = false;
      field.focus();
      field.select();
    },
  };
}

/** Builds the joined room for the link `roomLink`. */
export function createRoomScreen(roomLink: string, handlers: RoomHandlers): RoomScreen {
  const heading = el("h1", { className: "title", text: TITLE, attrs: { tabindex: "-1" } });
  const status = el("p", {
    className: "room__status",
    testId: "room-status",
    attrs: { role: "status" },
  });
  const notice = audioNotice(handlers.onEnableAudio);
  const share = shareFallback(roomLink);
  const copy = button({
    variant: "secondary",
    face: { label: "Copy link", icons: ["link"] },
    altFace: { label: "Copied", icons: ["link"] },
    testId: "copy-link",
  });
  const copied = el("span", { className: "visually-hidden", attrs: { role: "status" } });
  const list = el("ul", {
    className: "people__list",
    testId: "participant-list",
    attrs: { role: "list", "aria-labelledby": "people-heading" },
  });
  const mute = button({
    variant: "secondary",
    face: { label: "Mute", icons: ["mic", "mic-off"] },
    testId: "mute-button",
  });
  mute.setAttribute("aria-pressed", "false");
  const leave = button({
    variant: "danger",
    face: { label: "Leave", icons: ["log-out"] },
    testId: "leave-button",
  });
  const chat = createChatPanel(handlers.onSendChat);
  let revertCopied: ReturnType<typeof setTimeout> | undefined;
  let shownRows = "";

  async function copyLink(): Promise<void> {
    if (!(await handlers.onCopyLink())) {
      share.reveal();
      return;
    }
    showAltFace(copy, true);
    copied.textContent = "Link copied.";
    clearTimeout(revertCopied);
    revertCopied = setTimeout(() => {
      showAltFace(copy, false);
      copied.textContent = "";
    }, COPIED_NOTICE_MS);
  }

  copy.addEventListener("click", () => {
    void copyLink();
  });
  mute.addEventListener("click", handlers.onToggleMute);
  leave.addEventListener("click", handlers.onLeave);

  const element = el("div", { className: "room" }, [
    el("header", { className: "room__intro" }, [heading, status, notice]),
    el("section", { className: "people", attrs: { "aria-labelledby": "people-heading" } }, [
      el("div", { className: "people__head" }, [
        el("h2", { className: "heading", text: "In this room", attrs: { id: "people-heading" } }),
        copy,
        copied,
      ]),
      share.element,
      list,
    ]),
    el("div", { className: "controls", attrs: { role: "group", "aria-label": "Call controls" } }, [
      mute,
      leave,
    ]),
    chat.element,
  ]);

  return {
    element,
    title: TITLE,
    heading,
    update(state) {
      const rows = personRows(state);
      const signature = JSON.stringify(rows);
      if (signature !== shownRows) {
        shownRows = signature;
        list.replaceChildren(...rows.map(personItem));
      }
      const line = roomStatusLine(state.participants.length);
      if (status.textContent !== line) status.textContent = line;
      mute.setAttribute("aria-pressed", String(state.muted));
      chat.update(state);
    },
    setAudioBlocked(blocked) {
      notice.hidden = !blocked;
    },
    dispose() {
      clearTimeout(revertCopied);
      chat.dispose();
    },
  };
}
