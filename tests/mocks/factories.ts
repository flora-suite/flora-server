/**
 * Test data factories
 * Provides functions to create test data with sensible defaults
 */

import { generateId, generateToken } from "../../src/utils";
import type { User, NewUser } from "../../src/db/schema/users";
import type { Device, NewDevice } from "../../src/db/schema/devices";
import type { Recording, NewRecording, RecordingTopic } from "../../src/db/schema/recordings";
import type { DeviceEvent, NewDeviceEvent } from "../../src/db/schema/device-events";
import type { Layout, NewLayout } from "../../src/db/schema/layouts";
import type { Organization, NewOrganization, OrgMember, NewOrgMember } from "../../src/db/schema/organizations";

// ===== User Factories =====

export interface CreateUserOptions {
  id?: string;
  email?: string;
  passwordHash?: string;
  name?: string;
  avatar?: string;
  emailVerified?: boolean;
}

export function createTestUser(options: CreateUserOptions = {}): User {
  const id = options.id ?? generateId();
  return {
    id,
    email: options.email ?? `user-${id}@test.com`,
    passwordHash: options.passwordHash ?? "$argon2id$v=19$m=65536,t=2,p=1$testhashedpassword",
    name: options.name ?? `Test User ${id.slice(0, 6)}`,
    avatar: options.avatar ?? null,
    emailVerified: options.emailVerified ?? false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function createNewUser(options: CreateUserOptions = {}): NewUser {
  const id = options.id ?? generateId();
  return {
    id,
    email: options.email ?? `user-${id}@test.com`,
    passwordHash: options.passwordHash ?? "$argon2id$v=19$m=65536,t=2,p=1$testhashedpassword",
    name: options.name,
    avatar: options.avatar,
    emailVerified: options.emailVerified,
  };
}

// ===== Device Factories =====

export interface CreateDeviceOptions {
  id?: string;
  userId?: string;
  orgId?: string;
  machineId?: string;
  name?: string;
  type?: string;
  model?: string;
  serialNumber?: string;
  firmwareVersion?: string;
  location?: string;
  ipAddress?: string;
  status?: "online" | "offline" | "error";
  enabled?: boolean;
  lastSeen?: Date;
  deviceToken?: string;
  agentVersion?: string;
  agentStatus?: "running" | "stopped" | "error";
  rosDistro?: string;
}

export function createTestDevice(options: CreateDeviceOptions = {}): Device {
  const id = options.id ?? generateId();
  return {
    id,
    userId: options.userId ?? generateId(),
    orgId: options.orgId ?? null,
    machineId: options.machineId ?? `machine-${id}`,
    name: options.name ?? `Test Device ${id.slice(0, 6)}`,
    type: options.type ?? "ROS 2",
    model: options.model ?? null,
    serialNumber: options.serialNumber ?? null,
    firmwareVersion: options.firmwareVersion ?? null,
    location: options.location ?? null,
    ipAddress: options.ipAddress ?? null,
    status: options.status ?? "offline",
    enabled: options.enabled ?? true,
    lastSeen: options.lastSeen ?? null,
    deviceToken: options.deviceToken ?? null,
    deviceTokenExpiresAt: null,
    agentVersion: options.agentVersion ?? null,
    agentStatus: options.agentStatus ?? "stopped",
    agentUptime: options.agentUptime ?? null,
    cpuUsage: options.cpuUsage ?? null,
    memoryUsage: options.memoryUsage ?? null,
    diskUsage: options.diskUsage ?? null,
    rosDistro: options.rosDistro ?? null,
    rosNodeCount: options.rosNodeCount ?? null,
    rosTopicCount: options.rosTopicCount ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function createNewDevice(options: CreateDeviceOptions = {}): NewDevice {
  const id = options.id ?? generateId();
  return {
    id,
    userId: options.userId ?? generateId(),
    orgId: options.orgId,
    machineId: options.machineId,
    name: options.name ?? `Test Device ${id.slice(0, 6)}`,
    type: options.type ?? "ROS 2",
    model: options.model,
    serialNumber: options.serialNumber,
    firmwareVersion: options.firmwareVersion,
    location: options.location,
    ipAddress: options.ipAddress,
    status: options.status,
    enabled: options.enabled,
    deviceToken: options.deviceToken,
    agentVersion: options.agentVersion,
    agentStatus: options.agentStatus,
    rosDistro: options.rosDistro,
  };
}

// ===== Recording Factories =====

export interface CreateRecordingOptions {
  id?: string;
  deviceId?: string;
  userId?: string;
  orgId?: string;
  name?: string;
  format?: "mcap" | "bag" | "db3";
  size?: number;
  checksum?: string;
  status?: "uploading" | "processing" | "ready" | "error";
  errorMessage?: string;
  duration?: number;
  messageCount?: number;
  topicCount?: number;
  startTime?: Date;
  endTime?: Date;
  topics?: RecordingTopic[];
  storagePath?: string;
  storageUrl?: string;
}

export function createTestRecording(options: CreateRecordingOptions = {}): Recording {
  const id = options.id ?? generateId();
  return {
    id,
    deviceId: options.deviceId ?? null,
    userId: options.userId ?? generateId(),
    orgId: options.orgId ?? null,
    name: options.name ?? `Recording ${id.slice(0, 6)}`,
    format: options.format ?? "mcap",
    size: options.size ?? 1024 * 1024,
    checksum: options.checksum ?? null,
    status: options.status ?? "ready",
    errorMessage: options.errorMessage ?? null,
    duration: options.duration ?? 60,
    messageCount: options.messageCount ?? 1000,
    topicCount: options.topicCount ?? 2,
    startTime: options.startTime ?? new Date(Date.now() - 60000),
    endTime: options.endTime ?? new Date(),
    topics: options.topics ?? [
      { name: "/camera/image_raw", type: "sensor_msgs/Image", messageCount: 500 },
      { name: "/odom", type: "nav_msgs/Odometry", messageCount: 500 },
    ],
    storagePath: options.storagePath ?? `/recordings/${id}.mcap`,
    storageUrl: options.storageUrl ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function createNewRecording(options: CreateRecordingOptions = {}): NewRecording {
  const id = options.id ?? generateId();
  return {
    id,
    deviceId: options.deviceId,
    userId: options.userId ?? generateId(),
    orgId: options.orgId,
    name: options.name ?? `Recording ${id.slice(0, 6)}`,
    format: options.format ?? "mcap",
    size: options.size ?? 1024 * 1024,
    checksum: options.checksum,
    status: options.status,
    duration: options.duration,
    messageCount: options.messageCount,
    topicCount: options.topicCount,
    startTime: options.startTime,
    endTime: options.endTime,
    topics: options.topics,
    storagePath: options.storagePath,
    storageUrl: options.storageUrl,
  };
}

// ===== Event Factories =====

export interface CreateEventOptions {
  id?: string;
  deviceId?: string;
  eventType?: "maintenance" | "upgrade" | "repair" | "replacement" | "inspection" | "other";
  description?: string;
  startTime?: Date;
  duration?: number;
  metadata?: Record<string, string>;
  createdBy?: string;
}

export function createTestEvent(options: CreateEventOptions = {}): DeviceEvent {
  const id = options.id ?? generateId();
  return {
    id,
    deviceId: options.deviceId ?? generateId(),
    eventType: options.eventType ?? "maintenance",
    description: options.description ?? `Test event ${id.slice(0, 6)}`,
    startTime: options.startTime ?? new Date(),
    duration: options.duration ?? 30,
    metadata: options.metadata ?? {},
    createdBy: options.createdBy ?? generateId(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function createNewEvent(options: CreateEventOptions = {}): NewDeviceEvent {
  const id = options.id ?? generateId();
  return {
    id,
    deviceId: options.deviceId ?? generateId(),
    eventType: options.eventType ?? "maintenance",
    description: options.description ?? `Test event ${id.slice(0, 6)}`,
    startTime: options.startTime ?? new Date(),
    duration: options.duration ?? 30,
    metadata: options.metadata,
    createdBy: options.createdBy ?? generateId(),
  };
}

// ===== Layout Factories =====

export interface CreateLayoutOptions {
  id?: string;
  userId?: string;
  orgId?: string;
  name?: string;
  permission?: "CREATOR_WRITE" | "ORG_READ" | "ORG_WRITE";
  data?: unknown;
  savedAt?: Date;
}

export function createTestLayout(options: CreateLayoutOptions = {}): Layout {
  const id = options.id ?? generateId();
  return {
    id,
    userId: options.userId ?? generateId(),
    orgId: options.orgId ?? null,
    name: options.name ?? `Layout ${id.slice(0, 6)}`,
    permission: options.permission ?? "CREATOR_WRITE",
    data: options.data ?? { panels: [] },
    savedAt: options.savedAt ?? new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function createNewLayout(options: CreateLayoutOptions = {}): NewLayout {
  const id = options.id ?? generateId();
  return {
    id,
    userId: options.userId ?? generateId(),
    orgId: options.orgId,
    name: options.name ?? `Layout ${id.slice(0, 6)}`,
    permission: options.permission,
    data: options.data ?? { panels: [] },
    savedAt: options.savedAt ?? new Date(),
  };
}

// ===== Organization Factories =====

export interface CreateOrgOptions {
  id?: string;
  name?: string;
  slug?: string;
  description?: string;
  avatar?: string;
}

export function createTestOrg(options: CreateOrgOptions = {}): Organization {
  const id = options.id ?? generateId();
  return {
    id,
    name: options.name ?? `Organization ${id.slice(0, 6)}`,
    slug: options.slug ?? `org-${id.slice(0, 8).toLowerCase()}`,
    description: options.description ?? null,
    avatar: options.avatar ?? null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export function createNewOrg(options: CreateOrgOptions = {}): NewOrganization {
  const id = options.id ?? generateId();
  return {
    id,
    name: options.name ?? `Organization ${id.slice(0, 6)}`,
    slug: options.slug ?? `org-${id.slice(0, 8).toLowerCase()}`,
    description: options.description,
    avatar: options.avatar,
  };
}

export interface CreateOrgMemberOptions {
  orgId?: string;
  userId?: string;
  role?: "owner" | "admin" | "member";
  joinedAt?: Date;
}

export function createTestOrgMember(options: CreateOrgMemberOptions = {}): OrgMember {
  return {
    orgId: options.orgId ?? generateId(),
    userId: options.userId ?? generateId(),
    role: options.role ?? "member",
    joinedAt: options.joinedAt ?? new Date(),
  };
}

export function createNewOrgMember(options: CreateOrgMemberOptions = {}): NewOrgMember {
  return {
    orgId: options.orgId ?? generateId(),
    userId: options.userId ?? generateId(),
    role: options.role,
  };
}

// ===== Auth Factories =====

export interface CreateRefreshTokenOptions {
  id?: string;
  userId?: string;
  token?: string;
  expiresAt?: Date;
}

export function createTestRefreshToken(options: CreateRefreshTokenOptions = {}) {
  return {
    id: options.id ?? generateId(),
    userId: options.userId ?? generateId(),
    token: options.token ?? generateToken(),
    expiresAt: options.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
  };
}

// ===== Bulk Creation Helpers =====

export function createTestUsers(count: number, baseOptions: CreateUserOptions = {}): User[] {
  return Array.from({ length: count }, (_, i) =>
    createTestUser({ ...baseOptions, id: baseOptions.id ? `${baseOptions.id}-${i}` : undefined })
  );
}

export function createTestDevices(count: number, baseOptions: CreateDeviceOptions = {}): Device[] {
  return Array.from({ length: count }, (_, i) =>
    createTestDevice({ ...baseOptions, id: baseOptions.id ? `${baseOptions.id}-${i}` : undefined })
  );
}

export function createTestRecordings(count: number, baseOptions: CreateRecordingOptions = {}): Recording[] {
  return Array.from({ length: count }, (_, i) =>
    createTestRecording({ ...baseOptions, id: baseOptions.id ? `${baseOptions.id}-${i}` : undefined })
  );
}

export function createTestEvents(count: number, baseOptions: CreateEventOptions = {}): DeviceEvent[] {
  return Array.from({ length: count }, (_, i) =>
    createTestEvent({ ...baseOptions, id: baseOptions.id ? `${baseOptions.id}-${i}` : undefined })
  );
}
