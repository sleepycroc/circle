import type { CallSession, CallState } from "@circle/client";
import type { DisplayName, RoomId } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import { createAudioPlayback } from "./audio-playback.ts";
import type { AudioPlayback } from "./audio-playback.ts";
import { copyText } from "./clipboard.ts";
import { exposeSession } from "./debug-handle.ts";
import { checkDisplayName, readSavedName, saveName } from "./display-name.ts";
import { prepareCall } from "./join-flow.ts";
import { stopStream } from "./microphone.ts";
import {
  describeConfigError,
  describeFailure,
  describeMicProblem,
  JOIN_TIMEOUT_NOTICE,
  LEFT_NOTICE,
  UNEXPECTED_ERROR_NOTICE,
} from "./notice-copy.ts";
import type { NoticeCopy, NoticeFix } from "./notice-copy.ts";
import { fixAction, homeAction, renderNotice } from "./notice-view.ts";
import { createPrejoin } from "./prejoin-view.ts";
import type { PrejoinView } from "./prejoin-view.ts";
import { createRoomScreen } from "./room-screen.ts";
import type { RoomScreen } from "./room-screen.ts";
import { roomPath } from "./route.ts";
import { mountScreen } from "./screen.ts";

/** Longest a join waits for the server's welcome before the server is called unreachable. */
const JOIN_DEADLINE_MS = 15_000;

/** What the room page needs from the app around it. */
export interface RoomPageOptions {
  readonly root: HTMLElement;
  readonly roomId: RoomId;
  readonly onHome: () => void;
  /** False on the first paint of a page load, where moving focus would be unasked for. */
  readonly focusOnMount: boolean;
}

/** Everything one live call holds; all of it is released together. */
interface LiveCall {
  readonly session: CallSession;
  readonly stream: MediaStream;
  readonly audio: AudioPlayback;
  readonly unsubscribe: () => void;
  readonly deadline: ReturnType<typeof setTimeout>;
}

const localStore = (): Storage => window.localStorage;

/**
 * The page for one room link. It owns the path from the name form through the call to whatever
 * ends it, and releases the microphone and the connection on every way out.
 */
export class RoomPage {
  readonly #options: RoomPageOptions;
  #name: DisplayName | undefined;
  #prejoin: PrejoinView | undefined;
  #attempt: AbortController | undefined;
  #call: LiveCall | undefined;
  #screen: RoomScreen | undefined;

  constructor(options: RoomPageOptions) {
    this.#options = options;
    window.addEventListener("pagehide", this.#onPageHide);
    this.#showPrejoin(options.focusOnMount);
  }

  /** Ends any call or join attempt and stops listening; the next page replaces the elements. */
  dispose(): void {
    window.removeEventListener("pagehide", this.#onPageHide);
    this.#abortAttempt();
    this.#releaseCall();
  }

  /**
   * A hidden page may come back from the back-forward cache, so it is left showing the truth:
   * the call is over.
   */
  readonly #onPageHide = (): void => {
    if (this.#screen !== undefined) this.#finish(LEFT_NOTICE);
    else if (this.#attempt !== undefined || this.#call !== undefined) this.#cancel();
  };

  #showPrejoin(focus: boolean): void {
    const prejoin = createPrejoin(this.#name ?? readSavedName(localStore), {
      onSubmit: (text) => this.#submit(text),
      onCancel: () => this.#cancel(),
    });
    this.#prejoin = prejoin;
    mountScreen(this.#options.root, prejoin, focus);
  }

  #submit(text: string): void {
    const check = checkDisplayName(text);
    if (!check.ok) {
      this.#prejoin?.showProblem(check.problem);
      return;
    }
    saveName(localStore, check.name);
    this.#name = check.name;
    this.#beginJoin(check.name);
  }

  /**
   * Expected join failures come back as results and end on their own notices; anything that
   * still rejects is unexpected, and is shown unless the person already cancelled the attempt.
   */
  #beginJoin(displayName: DisplayName): void {
    const attempt = new AbortController();
    this.#attempt = attempt;
    this.#join(displayName, attempt).catch((error: unknown) => {
      if (attempt.signal.aborted) reportError(error);
      else this.#fail(error);
    });
  }

  async #join(displayName: DisplayName, attempt: AbortController): Promise<void> {
    const prepared = await prepareCall({
      roomId: this.#options.roomId,
      displayName,
      cancel: attempt.signal,
      onStep: (step) => this.#prejoin?.setStep(step),
    });
    if (this.#attempt !== attempt) {
      // The attempt was replaced after its last cancel check; do not leave its microphone open.
      if (prepared.kind === "ready") stopStream(prepared.stream);
      return;
    }
    this.#attempt = undefined;
    switch (prepared.kind) {
      case "cancelled":
        return;
      case "microphone":
        this.#showNotice(describeMicProblem(prepared.problem));
        return;
      case "config":
        this.#showNotice(describeConfigError(prepared.error));
        return;
      case "ready":
        this.#start(prepared.session, prepared.stream);
        return;
      default:
        assertNever(prepared);
    }
  }

  #start(session: CallSession, stream: MediaStream): void {
    const audio = createAudioPlayback({
      onBlockedChange: (blocked) => this.#screen?.setAudioBlocked(blocked),
      onError: (error) => this.#fail(error),
    });
    const deadline = setTimeout(() => this.#finish(JOIN_TIMEOUT_NOTICE), JOIN_DEADLINE_MS);
    const unsubscribe = session.subscribe((state) => this.#onState(state));
    this.#call = { session, stream, audio, unsubscribe, deadline };
    exposeSession(session);
    session.join().catch((error: unknown) => {
      if (this.#call?.session === session) this.#fail(error);
      else reportError(error);
    });
  }

  #onState(state: CallState): void {
    switch (state.status.kind) {
      case "idle":
      case "connecting":
        return;
      case "left":
        // Only this page calls leave(), and it unsubscribes first.
        return;
      case "joined":
        this.#showRoom(state);
        return;
      case "failed":
        this.#finish(describeFailure(state.status.failure));
        return;
      default:
        assertNever(state.status);
    }
  }

  #showRoom(state: CallState): void {
    const call = this.#call;
    if (call === undefined) return;
    clearTimeout(call.deadline);
    const screen = this.#screen ?? this.#openRoom(call);
    screen.update(state);
    call.audio.sync(state.participants);
  }

  #openRoom(call: LiveCall): RoomScreen {
    const link = `${window.location.origin}${roomPath(this.#options.roomId)}`;
    const screen = createRoomScreen(link, {
      onToggleMute: () => call.session.setMuted(!call.session.getState().muted),
      onLeave: () => this.#finish(LEFT_NOTICE),
      onCopyLink: () => copyText(link),
      onEnableAudio: () => call.audio.resume(),
      onSendChat: (text) => call.session.sendChat(text),
    });
    screen.element.append(call.audio.element);
    this.#screen = screen;
    this.#prejoin = undefined;
    mountScreen(this.#options.root, screen, true);
    return screen;
  }

  #finish(copy: NoticeCopy): void {
    this.#releaseCall();
    this.#showNotice(copy);
  }

  /** Reports an unexpected error and ends whatever was in progress on a notice that says so. */
  #fail(error: unknown): void {
    reportError(error);
    this.#abortAttempt();
    this.#finish(UNEXPECTED_ERROR_NOTICE);
  }

  #cancel(): void {
    this.#abortAttempt();
    this.#releaseCall();
    this.#prejoin?.setStep(undefined);
  }

  #abortAttempt(): void {
    this.#attempt?.abort();
    this.#attempt = undefined;
  }

  #releaseCall(): void {
    const call = this.#call;
    if (call === undefined) return;
    this.#call = undefined;
    this.#screen?.dispose();
    this.#screen = undefined;
    clearTimeout(call.deadline);
    call.unsubscribe();
    call.session.leave();
    stopStream(call.stream);
    call.audio.dispose();
    exposeSession(undefined);
  }

  #showNotice(copy: NoticeCopy): void {
    const { fix } = copy;
    const home = this.#options.onHome;
    const actions =
      fix === undefined
        ? [homeAction("primary", home)]
        : [fixAction(fix, () => this.#applyFix(fix)), homeAction("secondary", home)];
    this.#prejoin = undefined;
    mountScreen(this.#options.root, renderNotice(copy, actions), true);
  }

  #applyFix(fix: NoticeFix): void {
    switch (fix.kind) {
      case "reload":
        window.location.reload();
        return;
      case "rejoin":
        this.#rejoin();
        return;
      default:
        assertNever(fix.kind);
    }
  }

  #rejoin(): void {
    this.#showPrejoin(true);
    if (this.#name !== undefined) this.#beginJoin(this.#name);
  }
}
