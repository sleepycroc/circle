import { startServer } from "./app.ts";
import { ConfigError, loadConfig } from "./config.ts";

try {
  const server = startServer(loadConfig(process.env));
  console.log(`Circle server listening on ${server.url.href}`);
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  console.error(error.message);
  process.exit(1);
}
