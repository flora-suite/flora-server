import { pgTable, text, timestamp, pgEnum } from "drizzle-orm/pg-core";
import { users } from "./users";
import { organizations } from "./organizations";
import { devices } from "./devices";

/**
 * Registration status enum
 */
export const registrationStatusEnum = pgEnum("registration_status", [
  "pending",
  "completed",
  "expired",
]);

/**
 * Device registration requests table
 * Stores temporary registration requests initiated by flora-agent CLI
 * These are used for the interactive web-based device registration flow
 */
export const deviceRegistrationRequests = pgTable("device_registration_requests", {
  id: text("id").primaryKey(),

  // Registration code (format: XXXX-XXXX, 8 alphanumeric chars with hyphen)
  code: text("code").unique().notNull(),

  // Device information collected by agent
  machineId: text("machine_id").notNull(),
  hostname: text("hostname"),
  platform: text("platform"),
  ipAddress: text("ip_address"),
  systemInfo: text("system_info"), // JSON string containing CPU, memory, disk info

  // Filled after user confirmation on web
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  organizationId: text("organization_id").references(() => organizations.id, {
    onDelete: "set null",
  }),
  deviceName: text("device_name"),
  deviceType: text("device_type"),
  watchPaths: text("watch_paths"), // JSON array string

  // Generated after completion
  deviceId: text("device_id").references(() => devices.id, { onDelete: "set null" }),
  deviceToken: text("device_token"),

  // Status tracking
  status: registrationStatusEnum("status").default("pending").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type DeviceRegistrationRequest = typeof deviceRegistrationRequests.$inferSelect;
export type NewDeviceRegistrationRequest = typeof deviceRegistrationRequests.$inferInsert;
