import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { deviceService } from "../services";
import { auth } from "../middleware";
import { deviceListQuerySchema } from "../types";
import { eventRoutes } from "./events.routes";

const deviceRoutes = new Hono();

// Schema for frontend device updates (limited fields)
const frontendUpdateDeviceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  location: z.string().max(200).nullable().optional(),
  model: z.string().max(100).nullable().optional(),
  serialNumber: z.string().max(100).nullable().optional(),
});

// ===== User-facing routes (require authentication) =====

/**
 * GET /api/devices
 * Get all devices for the current user
 */
deviceRoutes.get(
  "/",
  auth(),
  zValidator("query", deviceListQuerySchema),
  async (c) => {
    const user = c.get("user");
    const query = c.req.valid("query");
    const result = await deviceService.getDevices(user.sub, query);
    return c.json(result);
  }
);

/**
 * GET /api/devices/:id
 * Get a specific device by ID
 */
deviceRoutes.get("/:id", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const device = await deviceService.getDevice(deviceId, user.sub);
  return c.json({ data: device });
});

/**
 * GET /api/devices/:id/topics
 * Get topics for a specific device
 */
deviceRoutes.get("/:id/topics", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const topics = await deviceService.getDeviceTopics(deviceId, user.sub);
  return c.json({ data: topics });
});

/**
 * PUT /api/devices/:id
 * Update a device (limited to editable fields from frontend)
 */
deviceRoutes.put(
  "/:id",
  auth(),
  zValidator("json", frontendUpdateDeviceSchema),
  async (c) => {
    const user = c.get("user");
    const deviceId = c.req.param("id");
    const input = c.req.valid("json");
    const device = await deviceService.updateDevice(deviceId, user.sub, input);
    return c.json({ data: device });
  }
);

/**
 * DELETE /api/devices/:id
 * Delete a device
 */
deviceRoutes.delete("/:id", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const deleted = await deviceService.deleteDevice(deviceId, user.sub);
  return c.json({ success: deleted });
});

/**
 * POST /api/devices/:id/disable
 * Disable a device
 */
deviceRoutes.post("/:id/disable", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const device = await deviceService.setDeviceEnabled(deviceId, user.sub, false);
  return c.json({ data: device });
});

/**
 * POST /api/devices/:id/enable
 * Enable a device
 */
deviceRoutes.post("/:id/enable", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const device = await deviceService.setDeviceEnabled(deviceId, user.sub, true);
  return c.json({ data: device });
});

/**
 * POST /api/devices/:id/regenerate-token
 * Generate a new device token for agent authentication
 */
deviceRoutes.post("/:id/regenerate-token", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const result = await deviceService.generateDeviceToken(deviceId, user.sub);
  return c.json({ data: result });
});

/**
 * GET /api/devices/:id/agent
 * Get agent info for a device
 */
deviceRoutes.get("/:id/agent", auth(), async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("id");
  const agentInfo = await deviceService.getDeviceAgentInfo(deviceId, user.sub);
  return c.json({ data: agentInfo });
});

// Mount event routes under /api/devices/:deviceId/events
deviceRoutes.route("/:deviceId/events", eventRoutes);

export { deviceRoutes };
