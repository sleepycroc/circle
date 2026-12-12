import { el, icon } from "./dom.ts";
import { connectionLabel } from "./room-model.ts";
import type { PersonRow } from "./room-model.ts";

function trailingState(row: PersonRow): readonly Node[] {
  if (row.state === "self") {
    return row.muted
      ? [el("span", { className: "person__state" }, [icon("mic-off"), "Muted"])]
      : [];
  }
  const { label, tone } = connectionLabel(row.state);
  const dot = el("span", { className: `dot dot--${tone}`, attrs: { "aria-hidden": "true" } });
  return [el("span", { className: "person__state" }, [dot, label])];
}

/**
 * One person in the room. `data-connection-state` is "self" on the viewer's own row, so a check
 * that waits for "connected" only ever matches a real peer connection.
 */
export function personItem(row: PersonRow): HTMLLIElement {
  const name = el(
    "span",
    { className: "person__name" },
    row.isSelf ? [row.name, el("span", { className: "person__you", text: " (you)" })] : [row.name],
  );
  return el(
    "li",
    {
      className: "person",
      testId: "participant",
      attrs: {
        "data-peer-id": row.id,
        "data-connection-state": row.state,
        "data-self": String(row.isSelf),
      },
    },
    [name, ...trailingState(row)],
  );
}
