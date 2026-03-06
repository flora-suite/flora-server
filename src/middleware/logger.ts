import type { MiddlewareHandler } from "hono";
import { env } from "../config";

export const logger = (): MiddlewareHandler => {
  return async (c, next) => {
    const start = Date.now();
    const method = c.req.method;
    const path = c.req.path;

    await next();

    const duration = Date.now() - start;
    const status = c.res.status;

    if (env.LOG_LEVEL === "debug") {
      const timestamp = new Date().toISOString();
      console.debug(
        `[${timestamp}] ${method} ${path} - ${status} (${duration}ms)`
      );
    }
  };
};
