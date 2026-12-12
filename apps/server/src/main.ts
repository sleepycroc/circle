import { ServerStartError, startServer } from "./app.ts";
import { reachableUrls, startupBanner } from "./banner.ts";
import { ConfigError, loadConfig } from "./config.ts";
import page from "../../web/index.html";

try {
  const config = loadConfig(process.env);
  const server = startServer(config, page);
  console.log(startupBanner(reachableUrls(config.host, server.port)));
} catch (error) {
  if (!(error instanceof ConfigError || error instanceof ServerStartError)) throw error;
  console.error(error.message);
  process.exit(1);
}
