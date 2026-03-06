import type { MiddlewareHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { verifyAccessToken, type JWTPayload } from "../utils";
import type { Device } from "../db/schema";

// Extend Hono's context variables type
declare module "hono" {
  interface ContextVariableMap {
    user: JWTPayload;
    device: Device;
  }
}

/**
 * Authentication middleware for user JWT tokens
 * Verifies JWT token from Authorization header
 * Sets user payload in context
 */
export const auth = (): MiddlewareHandler => {
  return async (c, next) => {
    const authHeader = c.req.header("Authorization");

    if (!authHeader) {
      throw new HTTPException(401, { message: "Authorization header required" });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      throw new HTTPException(401, { message: "Invalid authorization format" });
    }

    const token = parts[1]!;
    const payload = await verifyAccessToken(token);

    if (!payload) {
      throw new HTTPException(401, { message: "Invalid or expired token" });
    }

    c.set("user", payload);
    await next();
  };
};

/**
 * Authentication middleware for device tokens (used by Agent)
 * Verifies device token from Authorization header
 * Sets device in context
 */
export const deviceAuth = (): MiddlewareHandler => {
  return async (c, next) => {
    const authHeader = c.req.header("Authorization");

    if (!authHeader) {
      throw new HTTPException(401, { message: "Authorization header required" });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      throw new HTTPException(401, { message: "Invalid authorization format" });
    }

    const token = parts[1]!;

    // Import dynamically to avoid circular dependency
    const { deviceService } = await import("../services/device.service");
    const device = await deviceService.getDeviceByToken(token);

    if (!device) {
      throw new HTTPException(401, { message: "Invalid or expired device token" });
    }

    if (!device.enabled) {
      throw new HTTPException(403, { message: "Device is disabled" });
    }

    c.set("device", device);
    await next();
  };
};
