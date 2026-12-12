/** How close to the end of the log still counts as reading the latest message, in CSS pixels. */
export const FOLLOW_SLACK_PX = 48;

/** Inner size of the chat log, in CSS pixels. */
export interface LogBox {
  readonly width: number;
  readonly height: number;
}

/** Whether the reader is following the latest message, and the log size that verdict is for. */
export interface FollowState {
  readonly following: boolean;
  /** Size of the log when the size watcher last ran. */
  readonly settled: LogBox;
}

/** A new log follows the conversation until the reader scrolls away. */
export const INITIAL_FOLLOW: FollowState = { following: true, settled: { width: 0, height: 0 } };

/**
 * The state after a scroll event, given the log's size now and its distance from the end.
 * A scroll event can be delivered after the log changed size but before the size watcher ran;
 * the distance then describes the new layout, not the reader, so it changes nothing here and
 * the size watcher settles it in the same frame.
 */
export function followAfterScroll(state: FollowState, box: LogBox, gapToEnd: number): FollowState {
  if (box.width !== state.settled.width || box.height !== state.settled.height) return state;
  return { ...state, following: gapToEnd <= FOLLOW_SLACK_PX };
}

/** The state after the size watcher saw the log at `box`. Resizing never ends following. */
export function followAfterResize(state: FollowState, box: LogBox): FollowState {
  return { ...state, settled: box };
}

/** The state after the log was moved to its end on purpose. */
export function followAfterShowingLatest(state: FollowState): FollowState {
  return { ...state, following: true };
}
