import { MAX_DISPLAY_NAME_LENGTH, parseDisplayName } from "@circle/protocol";
import type { DisplayName } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";

/** Why a typed name was refused. */
export type NameProblem = "empty" | "too-long" | "invalid-characters";

/** Outcome of checking a typed name. */
export type NameCheck =
  | { readonly ok: true; readonly name: DisplayName }
  | { readonly ok: false; readonly problem: NameProblem };

/** Checks what a person typed as their name; `parseDisplayName` decides, this names the reason. */
export function checkDisplayName(text: string): NameCheck {
  const name = parseDisplayName(text);
  if (name !== undefined) return { ok: true, name };
  const trimmed = text.trim();
  if (trimmed.length === 0) return { ok: false, problem: "empty" };
  if (trimmed.length > MAX_DISPLAY_NAME_LENGTH) return { ok: false, problem: "too-long" };
  return { ok: false, problem: "invalid-characters" };
}

/** What to show under the name field for a refused name. */
export function nameProblemMessage(problem: NameProblem): string {
  switch (problem) {
    case "empty":
      return "Enter a name so people know who joined.";
    case "too-long":
      return `Use ${MAX_DISPLAY_NAME_LENGTH} characters or fewer.`;
    case "invalid-characters":
      return "That name has a character Circle can't show. Remove it and try again.";
    default:
      return assertNever(problem);
  }
}

const STORAGE_KEY = "circle.displayName";

/**
 * The name used last time on this device, or "" when none was saved.
 * `open` is called inside the guard because reaching `localStorage` itself throws when a
 * browser blocks site storage; a blocked store means no remembered name, not a broken page.
 */
export function readSavedName(open: () => Pick<Storage, "getItem">): string {
  try {
    return open().getItem(STORAGE_KEY) ?? "";
  } catch (error) {
    if (error instanceof DOMException) return "";
    throw error;
  }
}

/** Remembers `name` for the next visit; a blocked or full store is not an error worth showing. */
export function saveName(open: () => Pick<Storage, "setItem">, name: DisplayName): void {
  try {
    open().setItem(STORAGE_KEY, name);
  } catch (error) {
    if (error instanceof DOMException) return;
    throw error;
  }
}
