import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { deviceRegistrationService } from "../services";
import { auth } from "../middleware";
import {
  deviceRegisterInitSchema,
  deviceRegisterPollSchema,
  deviceRegisterConfirmSchema,
  deviceRegisterInfoQuerySchema,
} from "../types";

const deviceRegisterRoutes = new Hono();

/**
 * POST /api/device/register/init
 * Initialize device registration from flora-agent CLI
 * No authentication required
 */
deviceRegisterRoutes.post(
  "/init",
  zValidator("json", deviceRegisterInitSchema),
  async (c) => {
    const input = c.req.valid("json");
    const result = await deviceRegistrationService.initRegistration(input);
    return c.json({ data: result });
  }
);

/**
 * POST /api/device/register/poll
 * Poll registration status from flora-agent CLI
 * No authentication required
 */
deviceRegisterRoutes.post(
  "/poll",
  zValidator("json", deviceRegisterPollSchema),
  async (c) => {
    const { code } = c.req.valid("json");
    const result = await deviceRegistrationService.pollRegistration(code);
    return c.json({ data: result });
  }
);

/**
 * GET /api/device/register/info
 * Get registration request info for web page display
 * Requires user authentication
 */
deviceRegisterRoutes.get(
  "/info",
  auth(),
  zValidator("query", deviceRegisterInfoQuerySchema),
  async (c) => {
    const { code } = c.req.valid("query");
    const result = await deviceRegistrationService.getRegistrationInfo(code);
    return c.json({ data: result });
  }
);

/**
 * POST /api/device/register/confirm
 * Confirm registration from web
 * Requires user authentication
 */
deviceRegisterRoutes.post(
  "/confirm",
  auth(),
  zValidator("json", deviceRegisterConfirmSchema),
  async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const result = await deviceRegistrationService.confirmRegistration(
      user.sub,
      input
    );
    return c.json({ data: result });
  }
);

export { deviceRegisterRoutes };
