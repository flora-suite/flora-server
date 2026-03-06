import { pgTable, text, timestamp, integer, bigint, pgEnum, jsonb, real } from "drizzle-orm/pg-core";
import { devices } from "./devices";

/**
 * Recording format enum
 */
export const recordingFormatEnum = pgEnum("recording_format", ["mcap", "bag", "db3"]);

/**
 * Recording status enum
 */
export const recordingStatusEnum = pgEnum("recording_status", [
  "uploading",
  "processing",
  "ready",
  "error",
]);

/**
 * Recordings table
 * Stores metadata about recorded data files
 */
export const recordings = pgTable("recordings", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .references(() => devices.id, { onDelete: "set null" }),

  // File info
  name: text("name").notNull(),
  format: recordingFormatEnum("format").notNull(),
  size: bigint("size", { mode: "number" }).notNull(), // bytes
  checksum: text("checksum"), // sha256:...

  // Status
  status: recordingStatusEnum("status").default("uploading").notNull(),
  errorMessage: text("error_message"),

  // Recording metadata
  duration: real("duration"), // seconds (float)
  messageCount: bigint("message_count", { mode: "number" }),
  topicCount: integer("topic_count").default(0),
  startTime: timestamp("start_time", { withTimezone: true }),
  endTime: timestamp("end_time", { withTimezone: true }),

  // Topic details (stored as JSON)
  topics: jsonb("topics").$type<RecordingTopic[]>(),

  // Storage location
  storagePath: text("storage_path"), // S3 key or local path
  storageUrl: text("storage_url"), // Public URL for download

  // Owner
  userId: text("user_id").notNull(),
  orgId: text("org_id"),

  // Timestamps
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/**
 * Upload session status enum
 */
export const uploadSessionStatusEnum = pgEnum("upload_session_status", [
  "pending",
  "uploading",
  "completing",
  "completed",
  "aborted",
  "expired",
]);

/**
 * Upload sessions table
 * Tracks multipart upload sessions for resumable uploads
 */
export const uploadSessions = pgTable("upload_sessions", {
  id: text("id").primaryKey(),
  deviceId: text("device_id")
    .references(() => devices.id, { onDelete: "cascade" })
    .notNull(),

  // File info
  filename: text("filename").notNull(),
  size: bigint("size", { mode: "number" }).notNull(),
  checksum: text("checksum").notNull(),
  fileType: text("file_type").notNull(), // mcap, bag, db3

  // Chunk configuration
  chunkSize: integer("chunk_size").notNull(),
  totalChunks: integer("total_chunks").notNull(),

  // Recording metadata (stored for later)
  metadata: jsonb("metadata").$type<RecordingMetadata>(),

  // S3 multipart upload tracking
  s3UploadId: text("s3_upload_id"),
  s3Key: text("s3_key"),

  // Uploaded chunks tracking (array of chunk indices)
  uploadedChunks: jsonb("uploaded_chunks").$type<UploadedChunk[]>().default([]),

  // Status
  status: uploadSessionStatusEnum("status").default("pending").notNull(),

  // Owner (from device)
  userId: text("user_id").notNull(),

  // Timestamps
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true })
    .notNull(),
});

// Type definitions for JSON fields
export interface RecordingTopic {
  name: string;
  type: string;
  messageCount: number;
}

export interface RecordingMetadata {
  topics?: RecordingTopic[];
  startTime?: string;
  endTime?: string;
  duration?: number;
  messageCount?: number;
}

export interface UploadedChunk {
  index: number;
  etag: string;
  uploadedAt: string;
}

export type Recording = typeof recordings.$inferSelect;
export type NewRecording = typeof recordings.$inferInsert;
export type UploadSession = typeof uploadSessions.$inferSelect;
export type NewUploadSession = typeof uploadSessions.$inferInsert;
