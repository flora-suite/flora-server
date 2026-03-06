import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { deviceService } from "../services";
import { auth, deviceAuth } from "../middleware";
import {
  agentRegisterSchema,
  agentHeartbeatSchema,
} from "../types";

const agentRoutes = new Hono();

/**
 * POST /api/agent/register
 * Register a new device via Agent
 * Requires user token for initial registration
 */
agentRoutes.post(
  "/register",
  auth(),
  zValidator("json", agentRegisterSchema),
  async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const result = await deviceService.registerDevice(user.sub, input);

    // Return 201 for new device, 200 for existing
    const status = result.isNew ? 201 : 200;
    return c.json({ data: result }, status);
  }
);

/**
 * POST /api/agent/heartbeat
 * Handle agent heartbeat (uses device token)
 */
agentRoutes.post(
  "/heartbeat",
  deviceAuth(),
  zValidator("json", agentHeartbeatSchema),
  async (c) => {
    const device = c.get("device");
    const input = c.req.valid("json");
    const result = await deviceService.handleHeartbeat(device.id, input);
    return c.json({ data: result });
  }
);

/**
 * GET /api/agent/config
 * Get agent configuration (uses device token)
 */
agentRoutes.get("/config", deviceAuth(), async (c) => {
  const { recordingService } = await import("../services/recording.service");
  const config = recordingService.getAgentConfig();
  return c.json({ data: config });
});

export { agentRoutes };
