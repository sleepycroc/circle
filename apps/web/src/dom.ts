const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/** Glyphs defined in the sprite at the top of `index.html`. */
export type IconName = "mic" | "mic-off" | "link" | "log-out" | "loader";

/** What `el` sets on the element it creates. */
export interface ElementOptions {
  readonly className?: string;
  readonly text?: string;
  readonly testId?: string;
  readonly attrs?: Readonly<Record<string, string>>;
}

/** Creates an element with its class, text, test hook, attributes, and children in one call. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElementOptions = {},
  children: readonly (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className !== undefined) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.testId !== undefined) node.setAttribute("data-testid", options.testId);
  for (const [name, value] of Object.entries(options.attrs ?? {})) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** A decorative glyph from the sprite; it always sits beside a text label. */
export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("data-icon", name);
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(SVG_NAMESPACE, "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

/** One appearance of a button: its label and the glyphs before it. */
export interface ButtonFace {
  readonly label: string;
  /** Several glyphs share one slot; CSS shows the one that matches the button's state. */
  readonly icons?: readonly IconName[];
}

/** What `button` builds. */
export interface ButtonSpec {
  readonly variant: "primary" | "secondary" | "danger";
  readonly face: ButtonFace;
  /** A second appearance, such as a busy label, swapped in with `showAltFace`. */
  readonly altFace?: ButtonFace;
  readonly testId?: string;
  readonly submit?: boolean;
  readonly block?: boolean;
}

function buttonFace(face: ButtonFace, modifier: "default" | "alt"): HTMLSpanElement {
  const glyphs = face.icons ?? [];
  const slot =
    glyphs.length === 0 ? [] : [el("span", { className: "btn__glyph" }, glyphs.map(icon))];
  return el("span", { className: `btn__face btn__face--${modifier}` }, [
    ...slot,
    el("span", { text: face.label }),
  ]);
}

/**
 * Builds a button. Both faces are stacked in one grid cell, so the box is as large as the
 * larger face and does not change size when the face swaps.
 */
export function button(spec: ButtonSpec): HTMLButtonElement {
  const faces = [buttonFace(spec.face, "default")];
  if (spec.altFace !== undefined) faces.push(buttonFace(spec.altFace, "alt"));
  const className = `btn btn--${spec.variant}${spec.block === true ? " btn--block" : ""}`;
  const node = el(
    "button",
    { className, attrs: { type: spec.submit === true ? "submit" : "button" } },
    faces,
  );
  if (spec.testId !== undefined) node.setAttribute("data-testid", spec.testId);
  return node;
}

/** Swaps a button between its default face and its alternate face. */
export function showAltFace(node: HTMLButtonElement, alt: boolean): void {
  node.setAttribute("data-face", alt ? "alt" : "default");
}

/** What `navLink` builds. */
export interface NavLinkSpec {
  readonly label: string;
  readonly path: string;
  readonly variant: "primary" | "secondary";
  readonly testId?: string;
}

/**
 * Lets `anchor` navigate inside the app on a plain click. A modified click (new tab, new window,
 * download) is left to the browser, so the link keeps behaving like a link.
 */
export function routeInApp(anchor: HTMLElement, onNavigate: () => void): void {
  anchor.addEventListener("click", (event) => {
    const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (event.defaultPrevented || event.button !== 0 || modified) return;
    event.preventDefault();
    onNavigate();
  });
}

/** A real link, styled as a button, that navigates inside the app. */
export function navLink(spec: NavLinkSpec, onNavigate: () => void): HTMLAnchorElement {
  const anchor = el("a", { className: `btn btn--${spec.variant}`, attrs: { href: spec.path } }, [
    el("span", { className: "btn__face btn__face--default" }, [el("span", { text: spec.label })]),
  ]);
  if (spec.testId !== undefined) anchor.setAttribute("data-testid", spec.testId);
  routeInApp(anchor, onNavigate);
  return anchor;
}
