import { networkInterfaces } from "node:os";
import type { NetworkInterfaceInfo } from "node:os";
import { renderUnicodeCompact } from "uqr";

/** Network interfaces as `os.networkInterfaces()` reports them. */
export type Interfaces = Readonly<Record<string, readonly NetworkInterfaceInfo[] | undefined>>;

/** 169.254.0.0/16: self-assigned addresses other devices usually cannot reach. */
const isLinkLocal = (address: string): boolean => address.startsWith("169.254.");

const WILDCARD_HOSTS: ReadonlySet<string> = new Set(["0.0.0.0", "::", "[::]"]);

const urlFor = (host: string, port: number): URL =>
  new URL(`http://${host.includes(":") && !host.startsWith("[") ? `[${host}]` : host}:${port}/`);

/**
 * URLs where this machine serves Circle. A wildcard bind lists `localhost` first, then every
 * external IPv4 address except self-assigned link-local ones (the ones other devices on the LAN can
 * open); a specific host lists itself.
 */
export function reachableUrls(
  host: string,
  port: number,
  interfaces: Interfaces = networkInterfaces(),
): readonly URL[] {
  if (!WILDCARD_HOSTS.has(host)) return [urlFor(host, port)];
  const lan = Object.values(interfaces)
    .flatMap((entries) => entries ?? [])
    .filter((entry) => entry.family === "IPv4" && !entry.internal && !isLinkLocal(entry.address))
    .map((entry) => urlFor(entry.address, port));
  return [urlFor("localhost", port), ...lan];
}

/** Startup text: where to open Circle, a QR code for the first LAN URL, and the HTTPS caveat. */
export function startupBanner(urls: readonly URL[]): string {
  const [local, ...network] = urls;
  const lines = ["", "  Circle is running.", ""];
  if (local !== undefined) lines.push(`  Local:    ${local.href}`);
  for (const url of network) lines.push(`  Network:  ${url.href}`);
  const first = network[0];
  if (first !== undefined) {
    lines.push("", `  Scan to open ${first.href}`, renderUnicodeCompact(first.href, { border: 1 }));
  }
  lines.push(
    "",
    "  Browsers only allow the microphone on https:// or localhost.",
    "  To join from other devices, put Circle behind HTTPS: docs/deployment/remote-access.md",
    "",
  );
  return lines.join("\n");
}
