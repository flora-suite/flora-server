import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { eventService } from "../services";
import { auth } from "../middleware";
import {
  globalEventListQuerySchema,
  globalCreateEventSchema,
  updateEventSchema,
} from "../types";

const globalEventRoutes = new Hono();

// All event routes require authentication
globalEventRoutes.use("/*", auth());

/**
 * GET /api/events
 * Get all events for the authenticated user (across all their devices)
 */
globalEventRoutes.get(
  "/",
  zValidator("query", globalEventListQuerySchema),
  async (c) => {
    const user = c.get("user");
    const query = c.req.valid("query");
    const result = await eventService.getAllEvents(user.sub, query);
    return c.json(result);
  }
);

/**
 * GET /api/events/:eventId
 * Get a specific event by ID
 */
globalEventRoutes.get("/:eventId", async (c) => {
  const user = c.get("user");
  const eventId = c.req.param("eventId")!;
  const event = await eventService.getEventById(eventId, user.sub);
  return c.json({ data: event });
});

/**
 * POST /api/events
 * Create a new event (deviceId in body)
 */
globalEventRoutes.post(
  "/",
  zValidator("json", globalCreateEventSchema),
  async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const event = await eventService.createGlobalEvent(user.sub, input);
    return c.json({ data: event }, 201);
  }
);

/**
 * PATCH /api/events/:eventId
 * Update an event
 */
globalEventRoutes.patch(
  "/:eventId",
  zValidator("json", updateEventSchema),
  async (c) => {
    const user = c.get("user");
    const eventId = c.req.param("eventId")!;
    const input = c.req.valid("json");
    const event = await eventService.updateGlobalEvent(eventId, user.sub, input);
    return c.json({ data: event });
  }
);

/**
 * DELETE /api/events/:eventId
 * Delete an event
 */
globalEventRoutes.delete("/:eventId", async (c) => {
  const user = c.get("user");
  const eventId = c.req.param("eventId")!;
  const deleted = await eventService.deleteGlobalEvent(eventId, user.sub);
  return c.json({ success: deleted });
});

export { globalEventRoutes };
