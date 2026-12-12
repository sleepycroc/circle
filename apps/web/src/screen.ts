/** A full page of the app: its root element, its title, and the heading that names it. */
export interface Screen {
  readonly element: HTMLElement;
  readonly title: string;
  /** Focused when the screen replaces another, so keyboard and screen-reader users land on it. */
  readonly heading: HTMLElement;
}

/** Puts `screen` on the page and names the tab after it. */
export function mountScreen(root: HTMLElement, screen: Screen, focusHeading: boolean): void {
  root.replaceChildren(screen.element);
  document.title = `${screen.title} - Circle`;
  if (focusHeading) screen.heading.focus();
}
