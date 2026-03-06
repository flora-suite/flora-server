import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { eventService } from "../services";
import { auth } from "../middleware";
import {
  createEventSchema,
  updateEventSchema,
  eventListQuerySchema,
} from "../types";

const eventRoutes = new Hono();

// All event routes require authentication
eventRoutes.use("/*", auth());

/**
 * GET /api/devices/:deviceId/events
 * Get all events for a device
 */
eventRoutes.get(
  "/",
  zValidator("query", eventListQuerySchema),
  async (c) => {
    const user = c.get("user");
    const deviceId = c.req.param("deviceId")!;
    const query = c.req.valid("query");
    const result = await eventService.getEvents(deviceId, user.sub, query);
    return c.json(result);
  }
);

/**
 * GET /api/devices/:deviceId/events/:eventId
 * Get a specific event by ID
 */
eventRoutes.get("/:eventId", async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("deviceId")!;
  const eventId = c.req.param("eventId")!;
  const event = await eventService.getEvent(eventId, deviceId, user.sub);
  return c.json({ data: event });
});

/**
 * POST /api/devices/:deviceId/events
 * Create a new event
 */
eventRoutes.post(
  "/",
  zValidator("json", createEventSchema),
  async (c) => {
    const user = c.get("user");
    const deviceId = c.req.param("deviceId")!;
    const input = c.req.valid("json");
    const event = await eventService.createEvent(deviceId, user.sub, input);
    return c.json({ data: event }, 201);
  }
);

/**
 * PATCH /api/devices/:deviceId/events/:eventId
 * Update an event
 */
eventRoutes.patch(
  "/:eventId",
  zValidator("json", updateEventSchema),
  async (c) => {
    const user = c.get("user");
    const deviceId = c.req.param("deviceId")!;
    const eventId = c.req.param("eventId")!;
    const input = c.req.valid("json");
    const event = await eventService.updateEvent(eventId, deviceId, user.sub, input);
    return c.json({ data: event });
  }
);

/**
 * DELETE /api/devices/:deviceId/events/:eventId
 * Delete an event
 */
eventRoutes.delete("/:eventId", async (c) => {
  const user = c.get("user");
  const deviceId = c.req.param("deviceId")!;
  const eventId = c.req.param("eventId")!;
  const deleted = await eventService.deleteEvent(eventId, deviceId, user.sub);
  return c.json({ success: deleted });
});

export { eventRoutes };
