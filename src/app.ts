import { Hono } from "hono";
import { logger, cors, errorHandler } from "./middleware";
import { routes } from "./routes";

const app = new Hono();

// Global middleware
app.use("*", logger());
app.use("*", cors());

// Mount API routes
app.route("/api", routes);

// Root endpoint
app.get("/", (c) => {
  return c.json({
    name: "Flora Server",
    version: "0.1.0",
    documentation: "/api/health",
  });
});

// Global error handler
app.onError(errorHandler);

// 404 handler
app.notFound((c) => {
  return c.json(
    {
      error: {
        code: "NOT_FOUND",
        message: `Route ${c.req.method} ${c.req.path} not found`,
      },
    },
    404
  );
});

export { app };
