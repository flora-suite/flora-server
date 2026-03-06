import { pgTable, text, boolean, timestamp, integer, real, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { users } from "./users";
import { organizations } from "./organizations";

/**
 * Device status enum
 */
export const deviceStatusEnum = pgEnum("device_status", ["online", "offline", "error"]);

/**
 * Agent status enum
 */
export const agentStatusEnum = pgEnum("agent_status", ["running", "stopped", "error"]);

/**
 * Devices table
 * Represents ROS devices that can be connected and managed
 * Devices are created via Agent registration, not from frontend
 */
export const devices = pgTable("devices", {
  id: text("id").primaryKey(),
  // Owner - can be a user or an organization
  userId: text("user_id")
    .references(() => users.id, { onDelete: "cascade" })
    .notNull(),
  orgId: text("org_id").references(() => organizations.id, { onDelete: "set null" }),

  // Machine identifier (unique per machine, used for device deduplication)
  machineId: text("machine_id").unique(),

  // Device info
  name: text("name").notNull(),
  type: text("type").notNull(), // e.g., "ROS 2", "ROS 1", "Custom"
  model: text("model"),
  serialNumber: text("serial_number"),
  firmwareVersion: text("firmware_version"),
  location: text("location"),
  ipAddress: text("ip_address"),

  // Status
  status: deviceStatusEnum("status").default("offline").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  lastSeen: timestamp("last_seen", { withTimezone: true }),

  // Device token for agent authentication
  deviceToken: text("device_token").unique(),
  deviceTokenExpiresAt: timestamp("device_token_expires_at", { withTimezone: true }),

  // Agent info (populated by heartbeat)
  agentVersion: text("agent_version"),
  agentStatus: agentStatusEnum("agent_status").default("stopped"),
  agentUptime: integer("agent_uptime"), // seconds
  cpuUsage: real("cpu_usage"), // 0-100
  memoryUsage: real("memory_usage"), // 0-100
  diskUsage: real("disk_usage"), // 0-100

  // ROS info
  rosDistro: text("ros_distro"), // e.g., "humble", "noetic"
  rosNodeCount: integer("ros_node_count"),
  rosTopicCount: integer("ros_topic_count"),

  // Timestamps
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type Device = typeof devices.$inferSelect;
export type NewDevice = typeof devices.$inferInsert;

/**
 * Device topics cache
 * Stores the list of topics for each device (updated via heartbeat)
 */
export const deviceTopics = pgTable("device_topics", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .references(() => devices.id, { onDelete: "cascade" })
    .notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(),
  frequency: real("frequency"), // Hz
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type DeviceTopic = typeof deviceTopics.$inferSelect;
export type NewDeviceTopic = typeof deviceTopics.$inferInsert;
