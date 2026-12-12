import { describe, expect, test } from "bun:test";
import type { NetworkInterfaceInfo } from "node:os";
import { reachableUrls, startupBanner } from "../src/banner.ts";

const nic = (address: string, family: "IPv4" | "IPv6", internal: boolean): NetworkInterfaceInfo =>
  family === "IPv4"
    ? { address, family, internal, netmask: "255.255.255.0", mac: "00:00:00:00:00:00", cidr: null }
    : {
        address,
        family,
        internal,
        netmask: "ffff::",
        mac: "00:00:00:00:00:00",
        cidr: null,
        scopeid: 0,
      };

const interfaces = {
  lo0: [nic("127.0.0.1", "IPv4", true), nic("::1", "IPv6", true)],
  en0: [nic("192.168.1.20", "IPv4", false), nic("fe80::1", "IPv6", false)],
  en1: [nic("10.0.0.5", "IPv4", false)],
  en2: [nic("169.254.10.20", "IPv4", false)],
};

describe("reachableUrls", () => {
  test("a wildcard bind lists localhost first, then every external non-link-local IPv4 address", () => {
    expect(reachableUrls("0.0.0.0", 8080, interfaces).map((url) => url.href)).toEqual([
      "http://localhost:8080/",
      "http://192.168.1.20:8080/",
      "http://10.0.0.5:8080/",
    ]);
  });

  test("a specific host lists only itself, with IPv6 in brackets", () => {
    expect(reachableUrls("127.0.0.1", 3000, interfaces).map((url) => url.href)).toEqual([
      "http://127.0.0.1:3000/",
    ]);
    expect(reachableUrls("::1", 3000, interfaces).map((url) => url.href)).toEqual([
      "http://[::1]:3000/",
    ]);
  });
});

describe("startupBanner", () => {
  test("prints every URL and a QR code only when there is a LAN URL", () => {
    const withLan = startupBanner(reachableUrls("0.0.0.0", 8080, interfaces));
    expect(withLan).toContain("http://localhost:8080/");
    expect(withLan).toContain("http://10.0.0.5:8080/");
    expect(withLan).toContain("Scan to open http://192.168.1.20:8080/");
    expect(startupBanner(reachableUrls("127.0.0.1", 8080, interfaces))).not.toContain(
      "Scan to open",
    );
  });
});
