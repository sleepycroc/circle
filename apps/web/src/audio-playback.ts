import type { Participant } from "@circle/client";
import type { PeerId } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";
import { el } from "./dom.ts";

/** Plays every participant's audio, one `<audio>` element per peer. */
export interface AudioPlayback {
  /** Holds the audio elements; attach it to the page so they live and die with the room. */
  readonly element: HTMLElement;
  /** Starts audio for peers whose stream arrived and drops elements for peers who left. */
  sync(participants: readonly Participant[]): void;
  /** Starts playback again from a click, after the browser refused to start it unasked. */
  resume(): void;
  /** Stops and removes every audio element. */
  dispose(): void;
}

/** How the playback reports to the page that shows it. */
export interface AudioPlaybackEvents {
  /** Whether the browser is refusing to play audio until the person interacts with the page. */
  readonly onBlockedChange: (blocked: boolean) => void;
  /** Playback failed for a reason the page cannot fix by asking for a click. */
  readonly onError: (error: unknown) => void;
}

/** Why `play()` was refused: autoplay blocked, playback interrupted, or something unexpected. */
export type PlayFailure = "blocked" | "interrupted" | "unexpected";

/** Classifies an error `HTMLMediaElement.play()` rejected with. */
export function classifyPlayError(error: unknown): PlayFailure {
  if (!(error instanceof DOMException)) return "unexpected";
  if (error.name === "NotAllowedError") return "blocked";
  // AbortError: the element was removed or given another stream before playback began.
  if (error.name === "AbortError") return "interrupted";
  return "unexpected";
}

/** Creates the playback for one call. */
export function createAudioPlayback({
  onBlockedChange,
  onError,
}: AudioPlaybackEvents): AudioPlayback {
  const element = el("div", { attrs: { hidden: "" } });
  const players = new Map<PeerId, HTMLAudioElement>();
  let blocked = false;

  function setBlocked(next: boolean): void {
    if (blocked === next) return;
    blocked = next;
    onBlockedChange(next);
  }

  async function play(audio: HTMLAudioElement): Promise<void> {
    try {
      await audio.play();
    } catch (error) {
      const failure = classifyPlayError(error);
      switch (failure) {
        case "blocked":
          setBlocked(true);
          return;
        case "interrupted":
          return;
        case "unexpected":
          onError(error);
          return;
        default:
          assertNever(failure);
      }
    }
  }

  function remove(id: PeerId, audio: HTMLAudioElement): void {
    audio.srcObject = null;
    audio.remove();
    players.delete(id);
  }

  return {
    element,
    sync(participants) {
      const streaming = new Set<PeerId>();
      for (const { id, stream } of participants) {
        if (stream === undefined) continue;
        streaming.add(id);
        const audio = players.get(id) ?? el("audio", { attrs: { "data-peer-id": id } });
        if (audio.srcObject === stream) continue;
        audio.autoplay = true;
        audio.srcObject = stream;
        players.set(id, audio);
        // Re-appending would detach the element first, which pauses a stream that is playing.
        if (audio.parentNode !== element) element.append(audio);
        void play(audio);
      }
      for (const [id, audio] of players) {
        if (!streaming.has(id)) remove(id, audio);
      }
    },
    resume() {
      setBlocked(false);
      for (const audio of players.values()) void play(audio);
    },
    dispose() {
      for (const [id, audio] of players) remove(id, audio);
    },
  };
}
