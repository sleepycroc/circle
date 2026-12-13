import { describe, expect, test } from "bun:test";
import {
  RELEASE_TARGETS,
  ReleaseVersionError,
  bunTarget,
  executableFileName,
  parseReleaseVersion,
  sha256Sums,
} from "./build-release.ts";

describe("parseReleaseVersion", () => {
  test("accepts a version without the leading v, with or without a prerelease suffix", () => {
    expect<string>(parseReleaseVersion("1.0.0")).toBe("1.0.0");
    expect<string>(parseReleaseVersion("1.1.0-rc.1")).toBe("1.1.0-rc.1");
  });

  test.each([undefined, "v1.0.0", "1.0", "1.0.0/../x", ""])("rejects %p", (raw) => {
    expect(() => parseReleaseVersion(raw)).toThrow(ReleaseVersionError);
  });
});

describe("release targets", () => {
  test("build the five platforms under circle-<version>-<os>-<arch>, with .exe on Windows", () => {
    const version = parseReleaseVersion("1.0.0");
    expect(
      RELEASE_TARGETS.map((target) => [bunTarget(target), executableFileName(version, target)]),
    ).toEqual([
      ["bun-linux-x64", "circle-1.0.0-linux-x64"],
      ["bun-linux-arm64", "circle-1.0.0-linux-arm64"],
      ["bun-darwin-arm64", "circle-1.0.0-darwin-arm64"],
      ["bun-darwin-x64", "circle-1.0.0-darwin-x64"],
      ["bun-windows-x64", "circle-1.0.0-windows-x64.exe"],
    ]);
  });
});

describe("sha256Sums", () => {
  test("writes one `<hash>  <name>` line per file, sorted by name", () => {
    expect(
      sha256Sums([
        { fileName: "circle-1.0.0-windows-x64.exe", sha256: "bb" },
        { fileName: "circle-1.0.0-darwin-arm64", sha256: "aa" },
      ]),
    ).toBe("aa  circle-1.0.0-darwin-arm64\nbb  circle-1.0.0-windows-x64.exe\n");
  });
});
