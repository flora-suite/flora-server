import { z } from "zod";

// ===== Request Schemas =====

export const registerSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password too long"),
  name: z.string().min(1).max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(1, "Password is required"),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});

// Layout schemas
export const layoutPermissionSchema = z.enum(["CREATOR_WRITE", "ORG_READ", "ORG_WRITE"]);

export const layoutListQuerySchema = z.object({
  orgId: z.string().optional(),
});

export const createLayoutSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Name is required").max(255),
  permission: layoutPermissionSchema.default("CREATOR_WRITE"),
  data: z.unknown(),
  savedAt: z.string().datetime(),
  orgId: z.string().optional(),
});

export const updateLayoutSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  permission: layoutPermissionSchema.optional(),
  data: z.unknown().optional(),
  savedAt: z.string().datetime(),
});

// Organization schemas
export const orgRoleSchema = z.enum(["owner", "admin", "member"]);

export const createOrgSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens")
    .min(2)
    .max(50)
    .optional(),
  description: z.string().max(500).optional(),
  avatar: z.string().url().optional(),
});

export const updateOrgSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/, "Slug must be lowercase alphanumeric with hyphens")
    .min(2)
    .max(50)
    .optional(),
  description: z.string().max(500).optional(),
  avatar: z.string().url().nullable().optional(),
});

export const addMemberSchema = z.object({
  email: z.string().email("Invalid email format"),
  role: orgRoleSchema.default("member"),
});

export const updateMemberRoleSchema = z.object({
  role: orgRoleSchema,
});

// Device schemas
export const deviceStatusSchema = z.enum(["online", "offline", "error"]);
export const agentStatusSchema = z.enum(["running", "stopped", "error"]);

// Agent registration schema (for device registration via Agent)
export const agentRegisterSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  type: z.string().min(1, "Type is required").max(50),
  ipAddress: z.string().ip().optional(),
  machineId: z.string().min(1, "Machine ID is required").max(255),
});

export const createDeviceSchema = z.object({
  name: z.string().min(1, "Name is required").max(100),
  type: z.string().min(1, "Type is required").max(50),
  model: z.string().max(100).optional(),
  serialNumber: z.string().max(100).optional(),
  firmwareVersion: z.string().max(50).optional(),
  location: z.string().max(200).optional(),
  ipAddress: z.string().ip().optional(),
  orgId: z.string().optional(),
});

export const updateDeviceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  type: z.string().min(1).max(50).optional(),
  model: z.string().max(100).nullable().optional(),
  serialNumber: z.string().max(100).nullable().optional(),
  firmwareVersion: z.string().max(50).nullable().optional(),
  location: z.string().max(200).nullable().optional(),
  ipAddress: z.string().ip().nullable().optional(),
  enabled: z.boolean().optional(),
});

export const deviceListQuerySchema = z.object({
  orgId: z.string().optional(),
  search: z.string().optional(),
  status: deviceStatusSchema.optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

// Agent heartbeat schema (from device agent)
// Structured format with system and agent status separated
export const agentHeartbeatSchema = z.object({
  status: z.object({
    online: z.boolean(),
    system: z.object({
      cpuUsage: z.number().min(0).max(100),
      memoryUsage: z.number().min(0).max(100),
      diskUsage: z.number().min(0).max(100),
      uptime: z.number().int().nonnegative(),
    }),
    agent: z.object({
      version: z.string(),
      watchedPaths: z.array(z.string()),
      pendingUploads: z.number().int().nonnegative(),
      uploadingCount: z.number().int().nonnegative(),
    }),
    // Optional ROS-specific fields
    ros: z.object({
      distro: z.string().optional(),
      nodeCount: z.number().int().nonnegative().optional(),
      topicCount: z.number().int().nonnegative().optional(),
    }).optional(),
  }),
  // Optional topic list update
  topics: z.array(z.object({
    id: z.string(),
    name: z.string(),
    type: z.string(),
    frequency: z.number().optional(),
  })).optional(),
});

// Heartbeat response schema
export interface HeartbeatResponse {
  ack: boolean;
  serverTime: string;
}

// Device event schemas
export const eventTypeSchema = z.enum([
  "maintenance",
  "upgrade",
  "repair",
  "replacement",
  "inspection",
  "other",
]);

export const createEventSchema = z.object({
  eventType: eventTypeSchema,
  description: z.string().min(1, "Description is required").max(1000),
  startTime: z.string().datetime(),
  duration: z.number().int().positive("Duration must be positive"), // minutes
  metadata: z.record(z.string()).optional(),
});

export const updateEventSchema = z.object({
  eventType: eventTypeSchema.optional(),
  description: z.string().min(1).max(1000).optional(),
  startTime: z.string().datetime().optional(),
  duration: z.number().int().positive().optional(),
  metadata: z.record(z.string()).optional(),
});

export const eventListQuerySchema = z.object({
  eventType: eventTypeSchema.optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

// Global event schemas (for /api/events endpoint)
export const globalEventListQuerySchema = z.object({
  orgId: z.string().optional(),
  deviceId: z.string().optional(),
  eventType: eventTypeSchema.optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  search: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

export const globalCreateEventSchema = z.object({
  deviceId: z.string().min(1, "Device ID is required"),
  eventType: eventTypeSchema,
  description: z.string().min(1, "Description is required").max(1000),
  startTime: z.string().datetime(),
  duration: z.number().int().positive("Duration must be positive"), // minutes
  metadata: z.record(z.string()).optional(),
});

// ===== Response Types =====

export interface UserResponse {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface AuthResponse {
  user: UserResponse;
  accessToken: string;
  refreshToken: string;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
}

export interface OrgResponse {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  avatar: string | null;
  role?: "owner" | "admin" | "member";
  createdAt: string;
  updatedAt: string;
}

export interface OrgMemberResponse {
  userId: string;
  email: string;
  name: string | null;
  avatar: string | null;
  role: "owner" | "admin" | "member";
  joinedAt: string;
}

export interface DeviceResponse {
  id: string;
  name: string;
  type: string;
  model: string | null;
  serialNumber: string | null;
  firmwareVersion: string | null;
  location: string | null;
  ipAddress: string | null;
  status: "online" | "offline" | "error";
  enabled: boolean;
  lastSeen: string | null;
  agentVersion: string | null;
  agentStatus: "running" | "stopped" | "error" | null;
  agentUptime: number | null;
  cpuUsage: number | null;
  memoryUsage: number | null;
  diskUsage: number | null;
  rosDistro: string | null;
  rosNodeCount: number | null;
  rosTopicCount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceTopicResponse {
  id: string;
  name: string;
  type: string;
  frequency: number | null;
}

export interface DeviceListResponse {
  data: DeviceResponse[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DeviceEventResponse {
  id: string;
  deviceId: string;
  eventType: "maintenance" | "upgrade" | "repair" | "replacement" | "inspection" | "other";
  description: string;
  startTime: string;
  duration: number;
  metadata: Record<string, string>;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventListResponse {
  data: DeviceEventResponse[];
  total: number;
  page: number;
  pageSize: number;
}

// ===== Recording schemas =====

export const recordingTopicSchema = z.object({
  name: z.string(),
  type: z.string(),
  messageCount: z.number().int().nonnegative(),
});

export const recordingMetadataSchema = z.object({
  topics: z.array(recordingTopicSchema).optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  duration: z.number().nonnegative().optional(),
  messageCount: z.number().int().nonnegative().optional(),
});

export const initMultipartUploadSchema = z.object({
  filename: z.string().min(1, "Filename is required"),
  size: z.number().int().positive("Size must be positive"),
  checksum: z.string().min(1, "Checksum is required"),
  fileType: z.enum(["mcap", "bag", "db3"]),
  metadata: recordingMetadataSchema.optional(),
});

export const completeMultipartUploadSchema = z.object({
  parts: z.array(
    z.object({
      index: z.number().int().nonnegative(),
      etag: z.string(),
    })
  ),
});

export const recordingListQuerySchema = z.object({
  orgId: z.string().optional(),
  deviceId: z.string().optional(),
  status: z.enum(["uploading", "processing", "ready", "error"]).optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(20),
});

// ===== Inferred Request Types =====

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type LayoutListQuery = z.infer<typeof layoutListQuerySchema>;
export type CreateLayoutInput = z.infer<typeof createLayoutSchema>;
export type UpdateLayoutInput = z.infer<typeof updateLayoutSchema>;
export type CreateOrgInput = z.infer<typeof createOrgSchema>;
export type UpdateOrgInput = z.infer<typeof updateOrgSchema>;
export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type AgentRegisterInput = z.infer<typeof agentRegisterSchema>;
export type CreateDeviceInput = z.infer<typeof createDeviceSchema>;
export type UpdateDeviceInput = z.infer<typeof updateDeviceSchema>;
export type DeviceListQuery = z.infer<typeof deviceListQuerySchema>;
export type AgentHeartbeatInput = z.infer<typeof agentHeartbeatSchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type EventListQuery = z.infer<typeof eventListQuerySchema>;
export type InitMultipartUploadInput = z.infer<typeof initMultipartUploadSchema>;
export type CompleteMultipartUploadInput = z.infer<typeof completeMultipartUploadSchema>;
export type RecordingListQuery = z.infer<typeof recordingListQuerySchema>;

// ===== Agent Response Types =====

export interface AgentRegisterResponse {
  device: DeviceResponse;
  token: string;
  isNew: boolean;
}

// ===== Device Registration Flow Schemas (Web-based registration) =====

/**
 * System info collected by flora-agent
 */
export const deviceSystemInfoSchema = z.object({
  cpuCores: z.number().int().positive().optional(),
  cpuModel: z.string().optional(),
  memoryGB: z.number().positive().optional(),
  diskGB: z.number().positive().optional(),
  osName: z.string().optional(),
  kernelVersion: z.string().optional(),
});

/**
 * POST /api/device/register/init
 * Initialize registration from flora-agent CLI
 */
export const deviceRegisterInitSchema = z.object({
  machineId: z.string().min(1, "Machine ID is required").max(255),
  hostname: z.string().max(255).optional(),
  platform: z.string().max(64).optional(),
  ipAddress: z.string().ip().optional(),
  systemInfo: deviceSystemInfoSchema.optional(),
});

/**
 * POST /api/device/register/poll
 * Poll for registration status from flora-agent CLI
 */
export const deviceRegisterPollSchema = z.object({
  code: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, "Invalid registration code format"),
});

/**
 * POST /api/device/register/confirm
 * Confirm registration from web (requires user auth)
 */
export const deviceRegisterConfirmSchema = z.object({
  code: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, "Invalid registration code format"),
  name: z.string().min(1, "Device name is required").max(100),
  type: z.string().min(1, "Device type is required").max(50),
  organizationId: z.string().optional(),
  watchPaths: z.array(z.string()).optional(),
});

/**
 * GET /api/device/register/info
 * Get registration request info for web page display
 */
export const deviceRegisterInfoQuerySchema = z.object({
  code: z.string().regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, "Invalid registration code format"),
});

export type DeviceSystemInfo = z.infer<typeof deviceSystemInfoSchema>;
export type DeviceRegisterInitInput = z.infer<typeof deviceRegisterInitSchema>;
export type DeviceRegisterPollInput = z.infer<typeof deviceRegisterPollSchema>;
export type DeviceRegisterConfirmInput = z.infer<typeof deviceRegisterConfirmSchema>;

// ===== Device Registration Flow Response Types =====

export interface DeviceRegisterInitResponse {
  code: string;
  registrationUrl: string;
  expiresAt: string;
  expiresIn: number; // seconds
}

export type DeviceRegisterPollStatus = "pending" | "completed" | "expired";

export interface DeviceRegisterPollResponsePending {
  status: "pending";
}

export interface DeviceRegisterPollResponseExpired {
  status: "expired";
}

export interface DeviceRegisterPollResponseCompleted {
  status: "completed";
  deviceToken: string;
  device: {
    id: string;
    name: string;
    type: string;
    organizationId: string | null;
    organizationName: string | null;
  };
  config: {
    watchPaths: string[];
    uploadChunkSize: number;
    heartbeatInterval: number;
  };
}

export type DeviceRegisterPollResponse =
  | DeviceRegisterPollResponsePending
  | DeviceRegisterPollResponseExpired
  | DeviceRegisterPollResponseCompleted;

export interface DeviceRegisterInfoResponse {
  code: string;
  machineId: string;
  hostname: string | null;
  platform: string | null;
  ipAddress: string | null;
  systemInfo: DeviceSystemInfo | null;
  expiresAt: string;
  expiresIn: number;
}

export interface DeviceRegisterConfirmResponse {
  success: boolean;
}

