import { clientConfigSchema } from "@circle/protocol";
import type { IceServer } from "@circle/protocol";
import { DEFAULT_ROOM_CAPACITY } from "@circle/room";
import { z } from "zod";

/** Default port the server listens on when `PORT` is unset. */
export const DEFAULT_PORT = 8080;
/** Default interface the server binds when `HOST` is unset: every IPv4 interface. */
export const DEFAULT_HOST = "0.0.0.0";
/** ICE servers handed to clients when `CIRCLE_ICE_SERVERS` is unset: one public STUN server. */
export const DEFAULT_ICE_SERVERS: readonly IceServer[] = [
  { urls: "stun:stun.cloudflare.com:3478" },
];

/** Everything the server needs to start, parsed once from the environment. */
export type Config = {
  readonly host: string;
  /** TCP port; `0` lets the operating system pick a free one. */
  readonly port: number;
  /** Most peers one room holds at once. */
  readonly roomCapacity: number;
  /** ICE servers clients receive from `GET /api/config`. */
  readonly iceServers: readonly IceServer[];
};

/** Environment variables as the process sees them. */
export type Environment = Readonly<Record<string, string | undefined>>;

/** The environment holds a value the server cannot run with. */
export class ConfigError extends Error {
  override readonly name = "ConfigError";
}

const decimal = (max: number, min: number) =>
  z
    .string()
    .regex(/^\d+$/, "expected a whole number")
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

const jsonText = z.string().transform((text, context): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    context.addIssue({ code: "custom", message: `expected JSON: ${error.message}` });
    return z.NEVER;
  }
});

const environmentSchema = z.object({
  HOST: z.string().min(1).default(DEFAULT_HOST),
  PORT: decimal(65_535, 0).default(DEFAULT_PORT),
  CIRCLE_ROOM_CAPACITY: decimal(Number.MAX_SAFE_INTEGER, 1).default(DEFAULT_ROOM_CAPACITY),
  CIRCLE_ICE_SERVERS: jsonText
    .pipe(clientConfigSchema.unwrap().shape.iceServers)
    .default(DEFAULT_ICE_SERVERS),
});

/**
 * Parses the server configuration from `HOST`, `PORT`, `CIRCLE_ROOM_CAPACITY` and
 * `CIRCLE_ICE_SERVERS` (a JSON array of RTCIceServer objects); unset variables take their defaults.
 * @throws ConfigError naming every invalid variable.
 */
export function loadConfig(environment: Environment): Config {
  const parsed = environmentSchema.safeParse(environment);
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `  ${issue.path.map(String).join(".")}: ${issue.message}`,
    );
    throw new ConfigError(`Invalid configuration:\n${problems.join("\n")}`);
  }
  const { HOST, PORT, CIRCLE_ROOM_CAPACITY, CIRCLE_ICE_SERVERS } = parsed.data;
  return {
    host: HOST,
    port: PORT,
    roomCapacity: CIRCLE_ROOM_CAPACITY,
    iceServers: CIRCLE_ICE_SERVERS,
  };
}
