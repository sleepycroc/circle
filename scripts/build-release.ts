// Builds the release executables and their SHA256SUMS into dist/.
// Usage: bun run build:release <version>   (for example `bun run build:release 1.0.0`)
// The release workflow (.github/workflows/release.yml) runs this same command.
import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

const ENTRY = "./apps/server/src/main.ts";
const OUT_DIR = "dist";

/** A release version without the leading `v`, for example `1.0.0` or `1.1.0-rc.1`. */
export type ReleaseVersion = string & { readonly __brand: "ReleaseVersion" };

type Os = "linux" | "darwin" | "windows";
type Arch = "x64" | "arm64";

export type ReleaseTarget = { readonly os: Os; readonly arch: Arch };

export const RELEASE_TARGETS = [
  { os: "linux", arch: "x64" },
  { os: "linux", arch: "arm64" },
  { os: "darwin", arch: "arm64" },
  { os: "darwin", arch: "x64" },
  { os: "windows", arch: "x64" },
] as const satisfies readonly ReleaseTarget[];

export type Checksum = { readonly fileName: string; readonly sha256: string };

/** The version argument is missing or is not a release version. */
export class ReleaseVersionError extends Error {
  override readonly name = "ReleaseVersionError";
}

const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function isReleaseVersion(raw: string): raw is ReleaseVersion {
  return VERSION_PATTERN.test(raw);
}

export function parseReleaseVersion(raw: string | undefined): ReleaseVersion {
  if (raw === undefined || !isReleaseVersion(raw)) {
    throw new ReleaseVersionError(
      `expected a version without the leading v, such as 1.0.0, got ${JSON.stringify(raw)}`,
    );
  }
  return raw;
}

export function bunTarget(target: ReleaseTarget): string {
  return `bun-${target.os}-${target.arch}`;
}

/** The file name of a platform's executable, for example `circle-1.0.0-linux-x64`. */
export function executableFileName(version: ReleaseVersion, target: ReleaseTarget): string {
  const base = `circle-${version}-${target.os}-${target.arch}`;
  switch (target.os) {
    case "windows":
      return `${base}.exe`;
    case "linux":
    case "darwin":
      return base;
    default:
      return assertNever(target.os);
  }
}

/** A SHA256SUMS file in the format `sha256sum --check` reads, sorted by file name. */
export function sha256Sums(checksums: readonly Checksum[]): string {
  return checksums
    .toSorted((a, b) => (a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : 0))
    .map(({ fileName, sha256 }) => `${sha256}  ${fileName}\n`)
    .join("");
}

function assertNever(value: never): never {
  throw new Error(`unexpected value: ${JSON.stringify(value)}`);
}

async function buildRelease(version: ReleaseVersion): Promise<void> {
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });
  const checksums: Checksum[] = [];
  for (const target of RELEASE_TARGETS) {
    const fileName = executableFileName(version, target);
    const outfile = join(OUT_DIR, fileName);
    await Bun.$`${process.execPath} build --compile --minify --target=${bunTarget(target)} ${ENTRY} --outfile ${outfile}`;
    const hasher = new Bun.CryptoHasher("sha256");
    hasher.update(await Bun.file(outfile).arrayBuffer());
    checksums.push({ fileName, sha256: hasher.digest("hex") });
  }
  await Bun.write(join(OUT_DIR, "SHA256SUMS"), sha256Sums(checksums));
  console.log(`Built ${checksums.length} executables and SHA256SUMS in ${OUT_DIR}/`);
}

if (import.meta.main) {
  try {
    await buildRelease(parseReleaseVersion(process.argv[2]));
  } catch (error) {
    if (!(error instanceof ReleaseVersionError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}
