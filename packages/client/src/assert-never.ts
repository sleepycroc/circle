/** Marks a branch the type checker proves unreachable; throws if it is reached at runtime. */
export function assertNever(value: never): never {
  throw new TypeError(`Unexpected variant: ${JSON.stringify(value)}`);
}
