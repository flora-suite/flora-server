import { APP_VERSION } from "./version";

const [command] = process.argv.slice(2);

if (command === "--version" || command === "-V") {
  console.log(`flora-server ${APP_VERSION}`);
  process.exit(0);
}

if (command === "--help" || command === "-h") {
  console.log("Usage: flora-server [--help] [--version]");
  console.log("\nStarts the Flora Server API service.");
  process.exit(0);
}

const [{ app }, { env }] = await Promise.all([import("./app"), import("./config")]);

const server = Bun.serve({
  port: env.PORT,
  fetch: app.fetch,
  // Allow large file uploads (500MB max)
  maxRequestBodySize: 500 * 1024 * 1024,
});

console.debug(`Flora Server started on http://localhost:${server.port}`);
