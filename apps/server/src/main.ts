import { ServerStartError, startServer } from "./app.ts";
import type { ServerHandle } from "./app.ts";
import { reachableUrls, startupBanner } from "./banner.ts";
import { ConfigError, loadConfig } from "./config.ts";
import page from "../../web/index.html";

/** Stops the server and exits 0 on the first SIGTERM or SIGINT, so `docker stop` and Ctrl+C end cleanly. */
function stopOnSignals(server: ServerHandle): void {
  const stop = (): void => {
    server.stop().then(
      () => process.exit(0),
      (error: unknown) => {
        console.error("Circle could not stop cleanly:", error);
        process.exit(1);
      },
    );
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

try {
  const config = loadConfig(process.env);
  const server = startServer(config, page);
  stopOnSignals(server);
  console.log(startupBanner(reachableUrls(config.host, server.port)));
} catch (error) {
  if (!(error instanceof ConfigError || error instanceof ServerStartError)) throw error;
  console.error(error.message);
  process.exit(1);
}
