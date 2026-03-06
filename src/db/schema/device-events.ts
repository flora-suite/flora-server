import { pgTable, text, timestamp, integer, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { devices } from "./devices";

/**
 * Event type enum
 */
export const eventTypeEnum = pgEnum("event_type", [
  "maintenance",
  "upgrade",
  "repair",
  "replacement",
  "inspection",
  "other",
]);

/**
 * Device events table
 * Records manual operations and events for devices
 */
export const deviceEvents = pgTable("device_events", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .references(() => devices.id, { onDelete: "cascade" })
    .notNull(),

  // Event info
  eventType: eventTypeEnum("event_type").notNull(),
  description: text("description").notNull(),
  startTime: timestamp("start_time", { withTimezone: true }).notNull(),
  duration: integer("duration").notNull(), // minutes

  // Metadata (key-value pairs)
  metadata: jsonb("metadata").$type<Record<string, string>>().default({}),

  // Creator info
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type DeviceEvent = typeof deviceEvents.$inferSelect;
export type NewDeviceEvent = typeof deviceEvents.$inferInsert;
