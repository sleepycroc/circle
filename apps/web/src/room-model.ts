import type { CallState, SendChatError } from "@circle/client";
import { MAX_CHAT_TEXT_LENGTH } from "@circle/protocol";
import type { PeerId } from "@circle/protocol";
import { assertNever } from "./assert-never.ts";

/** Which status colour a connection state takes. */
export type StateTone = "success" | "warning" | "danger" | "quiet";

/** One row of the people list. `state` is "self" for the viewer, who has no peer connection. */
export interface PersonRow {
  readonly id: PeerId;
  readonly name: string;
  readonly isSelf: boolean;
  readonly state: "self" | RTCPeerConnectionState;
  readonly muted: boolean;
}

/** People to list, the viewer first. Only the viewer's own mute state is known to this client. */
export function personRows(state: CallState): readonly PersonRow[] {
  const self: readonly PersonRow[] =
    state.self === undefined
      ? []
      : [
          {
            id: state.self.id,
            name: state.self.name,
            isSelf: true,
            state: "self",
            muted: state.muted,
          },
        ];
  const others = state.participants.map((participant): PersonRow => ({
    id: participant.id,
    name: participant.name,
    isSelf: false,
    state: participant.connectionState,
    muted: false,
  }));
  return [...self, ...others];
}

/** Words and colour for the state of the connection to one participant. */
export function connectionLabel(state: RTCPeerConnectionState): {
  readonly label: string;
  readonly tone: StateTone;
} {
  switch (state) {
    case "new":
    case "connecting":
      return { label: "Connecting...", tone: "warning" };
    case "connected":
      return { label: "Connected", tone: "success" };
    case "disconnected":
      return { label: "Reconnecting...", tone: "warning" };
    case "failed":
      return { label: "Connection failed", tone: "danger" };
    case "closed":
      return { label: "Left", tone: "quiet" };
    default:
      return assertNever(state);
  }
}

/** The room's status line: how many others are here, or what to do when nobody is. */
export function roomStatusLine(otherCount: number): string {
  if (otherCount === 0) return "You're the only one here. Share the link to invite people.";
  if (otherCount === 1) return "In the room with 1 other person.";
  return `In the room with ${otherCount} other people.`;
}

/** A chat message's send time, for people and for machines. */
export interface ChatTimestamp {
  readonly text: string;
  readonly iso: string;
}

/**
 * Formats the time a peer says it sent a message. The protocol accepts any non-negative integer,
 * so a value outside the range a `Date` can hold yields no timestamp instead of throwing.
 */
export function chatTimestamp(
  sentAt: number,
  clock: Intl.DateTimeFormat,
): ChatTimestamp | undefined {
  const date = new Date(sentAt);
  if (Number.isNaN(date.getTime())) return undefined;
  return { text: clock.format(date), iso: date.toISOString() };
}

/** What to show under the composer when a message was refused. */
export function chatProblemMessage(error: SendChatError): string {
  switch (error) {
    case "not-joined":
      return "You're not connected to the room, so the message wasn't sent.";
    case "empty":
      return "Type a message first.";
    case "too-long":
      return `Messages can be up to ${MAX_CHAT_TEXT_LENGTH} characters.`;
    default:
      return assertNever(error);
  }
}
