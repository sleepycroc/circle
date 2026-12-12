/**
 * Copies `text` to the clipboard. Resolves false when the page has no clipboard (it is not a
 * secure context) or the browser refused, so the caller can show the text to copy by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  if (!window.isSecureContext) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    if (error instanceof DOMException) return false;
    throw error;
  }
}
