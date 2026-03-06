import { app } from "./app";
import { env } from "./config";

const server = Bun.serve({
  port: env.PORT,
  fetch: app.fetch,
  // Allow large file uploads (500MB max)
  maxRequestBodySize: 500 * 1024 * 1024,
});

console.debug(`Flora Server started on http://localhost:${server.port}`);
