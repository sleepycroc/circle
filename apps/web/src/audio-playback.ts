import type { Participant } from "@circle/client";
import type { PeerId } from "@circle/protocol";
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

/**
 * Creates the playback for one call. `onBlockedChange` reports whether the browser is refusing
 * to play audio until the person interacts with the page.
 */
export function createAudioPlayback(onBlockedChange: (blocked: boolean) => void): AudioPlayback {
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
      if (!(error instanceof DOMException)) throw error;
      if (error.name === "NotAllowedError") {
        setBlocked(true);
        return;
      }
      // AbortError: the element was removed or given another stream before playback began.
      if (error.name !== "AbortError") throw error;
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
