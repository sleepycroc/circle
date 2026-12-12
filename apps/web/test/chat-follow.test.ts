import { describe, expect, test } from "bun:test";
import {
  FOLLOW_SLACK_PX,
  followAfterResize,
  followAfterScroll,
  followAfterShowingLatest,
  INITIAL_FOLLOW,
} from "../src/chat-follow.ts";
import type { FollowState, LogBox } from "../src/chat-follow.ts";

const desktop: LogBox = { width: 598, height: 655 };
const phone: LogBox = { width: 356, height: 292 };

/** A log the size watcher has already seen at `box`. */
function settledAt(box: LogBox, following: boolean): FollowState {
  return { ...followAfterResize(INITIAL_FOLLOW, box), following };
}

describe("following the latest chat message", () => {
  test("a new log is following when the size watcher first sees it", () => {
    expect(followAfterResize(INITIAL_FOLLOW, desktop).following).toBe(true);
  });

  test("scrolling well away from the end stops following", () => {
    const state = followAfterScroll(settledAt(desktop, true), desktop, FOLLOW_SLACK_PX + 1);
    expect(state.following).toBe(false);
  });

  test("scrolling back to within the slack of the end resumes following", () => {
    const state = followAfterScroll(settledAt(desktop, false), desktop, FOLLOW_SLACK_PX);
    expect(state.following).toBe(true);
  });

  test("a scroll event delivered before a size change was handled does not stop following", () => {
    const distanceInTheNewLayout = 713;
    const state = followAfterScroll(settledAt(desktop, true), phone, distanceInTheNewLayout);
    expect(state.following).toBe(true);
  });

  test("that same early scroll event does not resume following for a reader of history", () => {
    const state = followAfterScroll(settledAt(desktop, false), phone, 0);
    expect(state.following).toBe(false);
  });

  test("once the size watcher has seen the new size, a scroll there counts again", () => {
    const resized = followAfterResize(settledAt(desktop, true), phone);
    expect(followAfterScroll(resized, phone, FOLLOW_SLACK_PX + 1).following).toBe(false);
  });

  test.each([true, false])("a resize alone leaves following at %s", (following) => {
    expect(followAfterResize(settledAt(desktop, following), phone).following).toBe(following);
  });

  test("moving the log to its end on purpose makes the reader follow again", () => {
    expect(followAfterShowingLatest(settledAt(desktop, false)).following).toBe(true);
  });
});
