import type { CallState, ChatEntry, SendChatResult } from "@circle/client";
import { MAX_CHAT_TEXT_LENGTH } from "@circle/protocol";
import type { PeerId } from "@circle/protocol";
import {
  followAfterResize,
  followAfterScroll,
  followAfterShowingLatest,
  INITIAL_FOLLOW,
} from "./chat-follow.ts";
import type { LogBox } from "./chat-follow.ts";
import { button, el } from "./dom.ts";
import { chatProblemMessage, chatTimestamp } from "./room-model.ts";

/** The chat region of the room: the message log and the composer under it. */
export interface ChatPanel {
  readonly element: HTMLElement;
  /** Appends messages that arrived since the last call; sending is enabled only while joined. */
  update(state: CallState): void;
  /** Stops watching the log's size. */
  dispose(): void;
}

const EMPTY_HINT = "No messages yet. Only people in the room right now see what you send.";

/**
 * English wording to match the interface, with the 12 or 24 hour habit of the person's own
 * locale. Formatting in the locale itself would put its day-period word next to English text.
 */
const clock = new Intl.DateTimeFormat("en", {
  hour: "numeric",
  minute: "2-digit",
  hour12: new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12 ?? false,
});

function entryItem(entry: ChatEntry, selfId: PeerId | undefined): HTMLLIElement {
  const sender = entry.sender.id === selfId ? "You" : entry.sender.name;
  const meta: Node[] = [el("span", { className: "chat-entry__sender", text: sender })];
  const sentAt = chatTimestamp(entry.sentAt, clock);
  if (sentAt !== undefined) {
    meta.push(
      el("time", {
        className: "chat-entry__time",
        text: sentAt.text,
        attrs: { datetime: sentAt.iso },
      }),
    );
  }
  return el(
    "li",
    {
      className: "chat-entry",
      testId: "chat-entry",
      attrs: { "data-entry-id": entry.id, "data-sender-id": entry.sender.id },
    },
    [
      el("div", { className: "chat-entry__meta" }, meta),
      el("p", { className: "chat-entry__text", text: entry.text }),
    ],
  );
}

function messageInput(): HTMLInputElement {
  return el("input", {
    className: "field__input",
    testId: "chat-input",
    attrs: {
      id: "chat-input",
      name: "message",
      type: "text",
      autocomplete: "off",
      enterkeyhint: "send",
      maxlength: String(MAX_CHAT_TEXT_LENGTH),
      "aria-describedby": "chat-problem",
    },
  });
}

/**
 * Builds the chat region. The composer is a real form, so Enter sends through the browser's own
 * submission and never fires in the middle of an IME composition.
 */
export function createChatPanel(onSend: (text: string) => SendChatResult): ChatPanel {
  const empty = el("p", { className: "chat__empty", text: EMPTY_HINT });
  const entries = el("ol", { className: "chat__entries", attrs: { role: "list" } });
  const log = el(
    "div",
    {
      className: "chat__log",
      testId: "chat-log",
      attrs: { role: "log", "aria-labelledby": "chat-heading", tabindex: "0" },
    },
    [empty, entries],
  );
  const input = messageInput();
  const send = button({
    variant: "primary",
    face: { label: "Send" },
    testId: "chat-send",
    submit: true,
  });
  const problem = el("p", {
    className: "field__error",
    attrs: { id: "chat-problem", role: "status" },
  });
  const form = el("form", { className: "chat__composer" }, [
    el("label", { className: "field__label", text: "Message", attrs: { for: "chat-input" } }),
    el("div", { className: "chat__row" }, [input, send]),
    problem,
  ]);
  let rendered = 0;
  let joined = false;
  let follow = INITIAL_FOLLOW;

  function refreshSend(): void {
    send.disabled = !joined || input.value.trim().length === 0;
  }

  function logBox(): LogBox {
    return { width: log.clientWidth, height: log.clientHeight };
  }

  function showLatest(): void {
    log.scrollTop = log.scrollHeight;
    follow = followAfterShowingLatest(follow);
  }

  log.addEventListener("scroll", () => {
    const gapToEnd = log.scrollHeight - log.scrollTop - log.clientHeight;
    follow = followAfterScroll(follow, logBox(), gapToEnd);
  });
  // A log that shrinks (a rotated phone, an on-screen keyboard) must not hide the latest message
  // from someone who was reading it.
  const sizeWatch = new ResizeObserver(() => {
    follow = followAfterResize(follow, logBox());
    if (follow.following) showLatest();
  });
  sizeWatch.observe(log);

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const result = onSend(input.value);
    if (!result.ok) {
      problem.textContent = chatProblemMessage(result.error);
      return;
    }
    input.value = "";
    problem.textContent = "";
    input.focus();
    refreshSend();
  });
  input.addEventListener("input", () => {
    problem.textContent = "";
    refreshSend();
  });
  refreshSend();

  return {
    element: el("section", { className: "chat", attrs: { "aria-labelledby": "chat-heading" } }, [
      el("h2", { className: "heading", text: "Chat", attrs: { id: "chat-heading" } }),
      log,
      form,
    ]),
    update(state) {
      joined = state.status.kind === "joined";
      input.disabled = !joined;
      refreshSend();
      const fresh = state.chat.slice(rendered);
      const latest = fresh.at(-1);
      if (latest === undefined) return;
      const selfId = state.self?.id;
      entries.append(...fresh.map((entry) => entryItem(entry, selfId)));
      rendered = state.chat.length;
      empty.hidden = true;
      // Follow the conversation only for someone already at the end, or for their own message.
      if (follow.following || latest.sender.id === selfId) showLatest();
    },
    dispose() {
      sizeWatch.disconnect();
    },
  };
}
