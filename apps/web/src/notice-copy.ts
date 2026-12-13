import type { SessionFailure } from "@circle/client";
import type { ErrorCode } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import type { ConfigLoadError } from "./config.ts";
import type { MicProblem } from "./microphone.ts";

/** The one fix a notice offers: join the room again, or reload the page. */
export interface NoticeFix {
  readonly kind: "rejoin" | "reload";
  readonly label: string;
}

/** Copy for a full-screen notice: what happened, why, and the fix when one can help. */
export interface NoticeCopy {
  readonly title: string;
  readonly body: string;
  readonly fix: NoticeFix | undefined;
}

const TRY_AGAIN: NoticeFix = { kind: "rejoin", label: "Try again" };
const RETRY: NoticeFix = { kind: "rejoin", label: "Retry" };
const REJOIN: NoticeFix = { kind: "rejoin", label: "Rejoin" };

const HTTPS_RULE =
  "Browsers only allow microphone access on pages opened over HTTPS or on localhost.";

export const INVALID_LINK_NOTICE: NoticeCopy = {
  title: "This room link is not valid",
  body: "Check the link, or start a new room from the home page.",
  fix: undefined,
};

export const NOT_FOUND_NOTICE: NoticeCopy = {
  title: "Page not found",
  body: "Nothing lives at this address. You can start a new room from the home page.",
  fix: undefined,
};

export const LEFT_NOTICE: NoticeCopy = {
  title: "You left the room",
  body: "Your microphone is off and nobody in the room can hear you.",
  fix: REJOIN,
};

/** Shown when the server never welcomed this client before the join deadline. */
export const JOIN_TIMEOUT_NOTICE: NoticeCopy = {
  title: "Can't reach the server",
  body: "The server didn't answer in time. Check your connection, then try again.",
  fix: RETRY,
};

/** Shown when the call ends on an error Circle did not expect; reloading starts it clean. */
export const UNEXPECTED_ERROR_NOTICE: NoticeCopy = {
  title: "Something went wrong",
  body: "Circle hit an unexpected problem and left the room. Reload the page to join again.",
  fix: { kind: "reload", label: "Reload" },
};

/** Explains a microphone refusal: the cause, how to allow it, and the secure-page rule. */
export function describeMicProblem(problem: MicProblem): NoticeCopy {
  switch (problem) {
    case "insecure-context":
      return {
        title: "Microphone needs a secure page",
        body: `${HTTPS_RULE} Open Circle through an https:// address, then join again.`,
        fix: undefined,
      };
    case "denied":
      return {
        title: "Microphone access is blocked",
        body: `Circle needs your microphone so the room can hear you. Allow it for this site from the icon in the address bar or in your browser's site settings, then try again. ${HTTPS_RULE}`,
        fix: TRY_AGAIN,
      };
    case "not-found":
      return {
        title: "No microphone found",
        body: `Connect a microphone or a headset, and check that your system lets this browser use it, then try again. ${HTTPS_RULE}`,
        fix: TRY_AGAIN,
      };
    case "in-use":
      return {
        title: "Microphone is not responding",
        body: `Another app may be using it. Close other apps that use the microphone, then try again. ${HTTPS_RULE}`,
        fix: TRY_AGAIN,
      };
    case "unavailable":
      return {
        title: "Microphone could not start",
        body: `Allow microphone access for this site in your browser's site settings, then try again. ${HTTPS_RULE}`,
        fix: TRY_AGAIN,
      };
    default:
      return assertNever(problem);
  }
}

/** Explains why the client config could not be loaded. Every cause can be retried. */
export function describeConfigError(error: ConfigLoadError): NoticeCopy {
  switch (error) {
    case "unreachable":
      return {
        title: "Can't reach the server",
        body: "Circle couldn't load its settings. Check your connection, then try again.",
        fix: RETRY,
      };
    case "bad-status":
    case "bad-config":
      return {
        title: "Can't reach the server",
        body: "Circle asked the server for its settings and got nothing it can use. Try again in a moment.",
        fix: RETRY,
      };
    default:
      return assertNever(error);
  }
}

/** Explains why a call session ended without the person leaving. */
export function describeFailure(failure: SessionFailure): NoticeCopy {
  switch (failure.cause) {
    case "server-error":
      return describeServerError(failure.code);
    case "connect-failed":
      return {
        title: "Disconnected",
        body: "Circle couldn't connect to the server. Check your connection, then rejoin.",
        fix: REJOIN,
      };
    case "transport-closed":
      return {
        title: "Disconnected",
        body: "The connection to the server was lost. Rejoin to get back into the room.",
        fix: REJOIN,
      };
    default:
      return assertNever(failure);
  }
}

function describeServerError(code: ErrorCode): NoticeCopy {
  switch (code) {
    case "room-full":
      return {
        title: "This room is full",
        body: "Wait for someone to leave, then try again.",
        fix: TRY_AGAIN,
      };
    case "version-mismatch":
      return {
        title: "Please reload: Circle was updated",
        body: "This page is from an older version and can no longer join rooms. Reloading loads the current one.",
        fix: { kind: "reload", label: "Reload" },
      };
    case "bad-room":
      return INVALID_LINK_NOTICE;
    case "bad-message":
    case "not-joined":
      return {
        title: "Couldn't join the room",
        body: "The server didn't accept the request to join. Try again.",
        fix: TRY_AGAIN,
      };
    default:
      return assertNever(code);
  }
}
