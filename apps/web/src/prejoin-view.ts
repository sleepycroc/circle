import { MAX_DISPLAY_NAME_LENGTH } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import { nameProblemMessage } from "./display-name.ts";
import type { NameProblem } from "./display-name.ts";
import { button, el, showAltFace } from "./dom.ts";
import type { JoinStep } from "./join-flow.ts";
import type { Screen } from "./screen.ts";

const TITLE = "Join this room";
const IDLE_HINT = "Your browser will ask to use your microphone.";

/** What the pre-join form reports. */
export interface PrejoinHandlers {
  readonly onSubmit: (name: string) => void;
  readonly onCancel: () => void;
}

/** The pre-join form: a name, one action, and a line that says what a join is waiting on. */
export interface PrejoinView extends Screen {
  /** Locks the form and says what the attempt waits on; `undefined` unlocks it. */
  setStep(step: JoinStep | undefined): void;
  /** Says why the name was refused, keeps what was typed, and returns focus to the field. */
  showProblem(problem: NameProblem): void;
}

function stepHint(step: JoinStep): string {
  switch (step) {
    case "microphone":
      return "Allow microphone access in the browser prompt.";
    case "server":
      return "Connecting to the server...";
    default:
      return assertNever(step);
  }
}

function nameInput(initialName: string): HTMLInputElement {
  const input = el("input", {
    className: "field__input",
    testId: "name-input",
    attrs: {
      id: "display-name",
      name: "display-name",
      type: "text",
      autocomplete: "nickname",
      autocapitalize: "words",
      spellcheck: "false",
      enterkeyhint: "go",
      maxlength: String(MAX_DISPLAY_NAME_LENGTH),
      required: "",
      "aria-describedby": "display-name-error",
    },
  });
  input.value = initialName;
  return input;
}

/** Builds the pre-join form with `initialName` already typed in. */
export function createPrejoin(initialName: string, handlers: PrejoinHandlers): PrejoinView {
  const heading = el("h1", { className: "title", text: TITLE, attrs: { tabindex: "-1" } });
  const input = nameInput(initialName);
  const error = el("p", { className: "field__error", attrs: { id: "display-name-error" } });
  const join = button({
    variant: "primary",
    face: { label: "Join" },
    altFace: { label: "Joining...", icons: ["loader"] },
    testId: "join-button",
    submit: true,
    block: true,
  });
  const hint = el("p", { className: "hint", text: IDLE_HINT, attrs: { role: "status" } });
  const cancel = button({ variant: "secondary", face: { label: "Cancel" }, testId: "cancel-join" });
  cancel.hidden = true;
  const form = el("form", { className: "cover__body form", attrs: { novalidate: "" } }, [
    heading,
    el("div", { className: "field" }, [
      el("label", { className: "field__label", text: "Your name", attrs: { for: "display-name" } }),
      input,
      error,
    ]),
    join,
    el("div", { className: "form__status" }, [hint, cancel]),
  ]);
  let busy = false;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!busy) handlers.onSubmit(input.value);
  });
  input.addEventListener("input", () => {
    error.textContent = "";
    input.removeAttribute("aria-invalid");
  });
  cancel.addEventListener("click", () => {
    handlers.onCancel();
    input.focus();
  });

  return {
    element: el("section", { className: "cover" }, [form]),
    title: TITLE,
    heading,
    setStep(step) {
      busy = step !== undefined;
      input.readOnly = busy;
      form.setAttribute("aria-busy", String(busy));
      join.setAttribute("aria-disabled", String(busy));
      showAltFace(join, busy);
      hint.textContent = step === undefined ? IDLE_HINT : stepHint(step);
      cancel.hidden = !busy;
    },
    showProblem(problem) {
      error.textContent = nameProblemMessage(problem);
      input.setAttribute("aria-invalid", "true");
      input.focus();
    },
  };
}
