const encoder = new TextEncoder();

/** Parses JSON text no larger than `maxBytes` of UTF-8; undefined when it is too large or not JSON. */
export function parseBoundedJson(text: string, maxBytes: number): unknown {
  if (encoder.encode(text).byteLength > maxBytes) return undefined;
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
