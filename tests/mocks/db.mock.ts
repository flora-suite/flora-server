/**
 * Database mock utilities for unit testing
 * Provides mock implementations for database operations
 */

import type { User, NewUser } from "../../src/db/schema/users";
import type { Device, NewDevice, DeviceTopic, NewDeviceTopic } from "../../src/db/schema/devices";
import type { Recording, NewRecording, UploadSession, NewUploadSession, UploadedChunk } from "../../src/db/schema/recordings";
import type { DeviceEvent, NewDeviceEvent } from "../../src/db/schema/device-events";
import type { Layout, NewLayout } from "../../src/db/schema/layouts";
import type { Organization, NewOrganization, OrgMember, NewOrgMember } from "../../src/db/schema/organizations";

/**
 * In-memory database store for testing
 */
export interface MockDbStore {
  users: Map<string, User>;
  refreshTokens: Map<string, { userId: string; token: string; expiresAt: Date }>;
  devices: Map<string, Device>;
  deviceTopics: Map<string, DeviceTopic>;
  recordings: Map<string, Recording>;
  uploadSessions: Map<string, UploadSession>;
  events: Map<string, DeviceEvent>;
  layouts: Map<string, Layout>;
  organizations: Map<string, Organization>;
  orgMembers: Map<string, OrgMember>; // Key is `${orgId}:${userId}`
}

/**
 * Create a fresh mock database store
 */
export function createMockDbStore(): MockDbStore {
  return {
    users: new Map(),
    refreshTokens: new Map(),
    devices: new Map(),
    deviceTopics: new Map(),
    recordings: new Map(),
    uploadSessions: new Map(),
    events: new Map(),
    layouts: new Map(),
    organizations: new Map(),
    orgMembers: new Map(),
  };
}

/**
 * Global mock store instance
 */
let mockStore: MockDbStore = createMockDbStore();

/**
 * Reset the mock store (call in beforeEach)
 */
export function resetMockStore(): void {
  mockStore = createMockDbStore();
}

/**
 * Get the current mock store
 */
export function getMockStore(): MockDbStore {
  return mockStore;
}

/**
 * Create a mock user repository
 */
export function createMockUserRepository() {
  return {
    async findById(id: string): Promise<User | null> {
      return mockStore.users.get(id) ?? null;
    },

    async findByEmail(email: string): Promise<User | null> {
      for (const user of mockStore.users.values()) {
        if (user.email === email) {
          return user;
        }
      }
      return null;
    },

    async create(data: NewUser): Promise<User> {
      const user: User = {
        id: data.id,
        email: data.email,
        passwordHash: data.passwordHash,
        name: data.name ?? null,
        avatar: data.avatar ?? null,
        emailVerified: data.emailVerified ?? false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.users.set(user.id, user);
      return user;
    },

    async update(id: string, data: Partial<Omit<User, "id" | "createdAt">>): Promise<User | null> {
      const user = mockStore.users.get(id);
      if (!user) {
        return null;
      }
      const updated = { ...user, ...data, updatedAt: new Date() };
      mockStore.users.set(id, updated);
      return updated;
    },

    async delete(id: string): Promise<boolean> {
      return mockStore.users.delete(id);
    },

    async createRefreshToken(data: { id: string; userId: string; token: string; expiresAt: Date }): Promise<void> {
      mockStore.refreshTokens.set(data.token, data);
    },

    async findRefreshToken(token: string): Promise<{ userId: string; expiresAt: Date } | null> {
      const data = mockStore.refreshTokens.get(token);
      if (!data || data.expiresAt < new Date()) {
        return null;
      }
      return { userId: data.userId, expiresAt: data.expiresAt };
    },

    async deleteRefreshToken(token: string): Promise<void> {
      mockStore.refreshTokens.delete(token);
    },

    async deleteAllRefreshTokens(userId: string): Promise<void> {
      for (const [token, data] of mockStore.refreshTokens.entries()) {
        if (data.userId === userId) {
          mockStore.refreshTokens.delete(token);
        }
      }
    },
  };
}

/**
 * Create a mock device repository
 */
export function createMockDeviceRepository() {
  return {
    async findById(id: string): Promise<Device | null> {
      return mockStore.devices.get(id) ?? null;
    },

    async findByIdAndUserId(id: string, userId: string): Promise<Device | null> {
      const device = mockStore.devices.get(id);
      if (!device || device.userId !== userId) {
        return null;
      }
      return device;
    },

    async findAllForUser(userId: string, options?: { page?: number; pageSize?: number }): Promise<{ data: Device[]; total: number }> {
      const devices = Array.from(mockStore.devices.values()).filter((d) => d.userId === userId);
      const page = options?.page ?? 1;
      const pageSize = options?.pageSize ?? 20;
      const start = (page - 1) * pageSize;
      const data = devices.slice(start, start + pageSize);
      return { data, total: devices.length };
    },

    async create(data: NewDevice): Promise<Device> {
      const device: Device = {
        id: data.id,
        userId: data.userId,
        orgId: data.orgId ?? null,
        machineId: data.machineId ?? null,
        name: data.name,
        type: data.type,
        model: data.model ?? null,
        serialNumber: data.serialNumber ?? null,
        firmwareVersion: data.firmwareVersion ?? null,
        location: data.location ?? null,
        ipAddress: data.ipAddress ?? null,
        status: data.status ?? "offline",
        enabled: data.enabled ?? true,
        lastSeen: data.lastSeen ?? null,
        deviceToken: data.deviceToken ?? null,
        deviceTokenExpiresAt: data.deviceTokenExpiresAt ?? null,
        agentVersion: data.agentVersion ?? null,
        agentStatus: data.agentStatus ?? "stopped",
        agentUptime: data.agentUptime ?? null,
        cpuUsage: data.cpuUsage ?? null,
        memoryUsage: data.memoryUsage ?? null,
        diskUsage: data.diskUsage ?? null,
        rosDistro: data.rosDistro ?? null,
        rosNodeCount: data.rosNodeCount ?? null,
        rosTopicCount: data.rosTopicCount ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.devices.set(device.id, device);
      return device;
    },

    async update(id: string, data: Partial<Omit<Device, "id" | "createdAt">>): Promise<Device | null> {
      const device = mockStore.devices.get(id);
      if (!device) {
        return null;
      }
      const updated = { ...device, ...data, updatedAt: new Date() };
      mockStore.devices.set(id, updated);
      return updated;
    },

    async delete(id: string): Promise<boolean> {
      return mockStore.devices.delete(id);
    },

    async findByToken(token: string): Promise<Device | null> {
      for (const device of mockStore.devices.values()) {
        if (device.deviceToken === token) {
          return device;
        }
      }
      return null;
    },

    async findByMachineId(machineId: string): Promise<Device | null> {
      for (const device of mockStore.devices.values()) {
        if (device.machineId === machineId) {
          return device;
        }
      }
      return null;
    },
  };
}

/**
 * Create a mock recording repository
 */
export function createMockRecordingRepository() {
  return {
    async findById(id: string): Promise<Recording | null> {
      return mockStore.recordings.get(id) ?? null;
    },

    async findByIdAndUserId(id: string, userId: string): Promise<(Recording & { deviceName: string | null }) | null> {
      const recording = mockStore.recordings.get(id);
      if (!recording || recording.userId !== userId) {
        return null;
      }
      // Get device name
      const device = recording.deviceId ? mockStore.devices.get(recording.deviceId) : null;
      return { ...recording, deviceName: device?.name ?? null };
    },

    async findAll(options: {
      userId: string;
      deviceId?: string;
      status?: string;
      startTime?: Date;
      endTime?: Date;
      page?: number;
      pageSize?: number;
    }): Promise<{ data: (Recording & { deviceName: string | null })[]; total: number; page: number; pageSize: number }> {
      let recordings = Array.from(mockStore.recordings.values()).filter(
        (r) => r.userId === options.userId
      );

      if (options.deviceId) {
        recordings = recordings.filter((r) => r.deviceId === options.deviceId);
      }

      if (options.status) {
        recordings = recordings.filter((r) => r.status === options.status);
      }

      // Time range filter (simplified - check overlap)
      if (options.startTime) {
        recordings = recordings.filter(
          (r) => !r.endTime || r.endTime >= options.startTime!
        );
      }
      if (options.endTime) {
        recordings = recordings.filter(
          (r) => !r.startTime || r.startTime <= options.endTime!
        );
      }

      const page = options.page ?? 1;
      const pageSize = options.pageSize ?? 20;
      const start = (page - 1) * pageSize;
      const data = recordings.slice(start, start + pageSize).map((r) => {
        const device = r.deviceId ? mockStore.devices.get(r.deviceId) : null;
        return { ...r, deviceName: device?.name ?? null };
      });
      return { data, total: recordings.length, page, pageSize };
    },

    async create(data: NewRecording): Promise<Recording> {
      const recording: Recording = {
        id: data.id,
        deviceId: data.deviceId ?? null,
        userId: data.userId,
        orgId: data.orgId ?? null,
        name: data.name,
        format: data.format,
        size: data.size,
        checksum: data.checksum ?? null,
        status: data.status ?? "uploading",
        errorMessage: data.errorMessage ?? null,
        duration: data.duration ?? null,
        messageCount: data.messageCount ?? null,
        topicCount: data.topicCount ?? null,
        startTime: data.startTime ?? null,
        endTime: data.endTime ?? null,
        topics: data.topics ?? null,
        storagePath: data.storagePath ?? null,
        storageUrl: data.storageUrl ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.recordings.set(recording.id, recording);
      return recording;
    },

    async update(id: string, data: Partial<Omit<Recording, "id" | "createdAt">>): Promise<Recording | null> {
      const recording = mockStore.recordings.get(id);
      if (!recording) {
        return null;
      }
      const updated = { ...recording, ...data, updatedAt: new Date() };
      mockStore.recordings.set(id, updated);
      return updated;
    },

    async delete(id: string, userId: string): Promise<boolean> {
      const recording = mockStore.recordings.get(id);
      if (!recording || recording.userId !== userId) {
        return false;
      }
      return mockStore.recordings.delete(id);
    },

    // ===== Upload Sessions =====

    async createSession(data: NewUploadSession): Promise<UploadSession> {
      const session: UploadSession = {
        id: data.id,
        deviceId: data.deviceId,
        userId: data.userId,
        filename: data.filename,
        size: data.size,
        checksum: data.checksum,
        fileType: data.fileType,
        chunkSize: data.chunkSize,
        totalChunks: data.totalChunks,
        metadata: data.metadata ?? null,
        s3UploadId: data.s3UploadId ?? null,
        s3Key: data.s3Key ?? null,
        uploadedChunks: data.uploadedChunks ?? [],
        status: data.status ?? "pending",
        createdAt: new Date(),
        expiresAt: data.expiresAt,
      };
      mockStore.uploadSessions.set(session.id, session);
      return session;
    },

    async findSessionById(id: string): Promise<UploadSession | null> {
      return mockStore.uploadSessions.get(id) ?? null;
    },

    async findSessionByIdAndDeviceId(id: string, deviceId: string): Promise<UploadSession | null> {
      const session = mockStore.uploadSessions.get(id);
      if (!session || session.deviceId !== deviceId) {
        return null;
      }
      return session;
    },

    async updateSession(id: string, data: Partial<Omit<UploadSession, "id" | "createdAt">>): Promise<UploadSession | null> {
      const session = mockStore.uploadSessions.get(id);
      if (!session) {
        return null;
      }
      const updated = { ...session, ...data };
      mockStore.uploadSessions.set(id, updated);
      return updated;
    },

    async addUploadedChunk(sessionId: string, chunk: UploadedChunk): Promise<UploadSession | null> {
      const session = mockStore.uploadSessions.get(sessionId);
      if (!session) return null;

      const chunks = session.uploadedChunks ?? [];
      const existingIndex = chunks.findIndex((c) => c.index === chunk.index);
      if (existingIndex >= 0) {
        chunks[existingIndex] = chunk;
      } else {
        chunks.push(chunk);
      }

      const updated = { ...session, uploadedChunks: chunks, status: "uploading" as const };
      mockStore.uploadSessions.set(sessionId, updated);
      return updated;
    },

    async deleteSession(id: string): Promise<boolean> {
      return mockStore.uploadSessions.delete(id);
    },

    async deleteExpiredSessions(): Promise<number> {
      const now = new Date();
      let count = 0;
      for (const [id, session] of mockStore.uploadSessions.entries()) {
        if (session.expiresAt < now) {
          mockStore.uploadSessions.delete(id);
          count++;
        }
      }
      return count;
    },

    async findSessionsByDeviceId(deviceId: string): Promise<UploadSession[]> {
      return Array.from(mockStore.uploadSessions.values()).filter(
        (s) => s.deviceId === deviceId
      );
    },
  };
}

/**
 * Create a mock event repository
 */
export function createMockEventRepository() {
  const getEventWithDeviceName = (event: DeviceEvent): DeviceEvent & { deviceName: string | null } => {
    const device = mockStore.devices.get(event.deviceId);
    return { ...event, deviceName: device?.name ?? null };
  };

  return {
    async findById(id: string): Promise<DeviceEvent | null> {
      return mockStore.events.get(id) ?? null;
    },

    async findByIdAndDeviceId(id: string, deviceId: string): Promise<DeviceEvent | null> {
      const event = mockStore.events.get(id);
      if (!event || event.deviceId !== deviceId) {
        return null;
      }
      return event;
    },

    async findAll(options: {
      deviceId: string;
      eventType?: string;
      startDate?: Date;
      endDate?: Date;
      page?: number;
      pageSize?: number;
    }): Promise<{ data: DeviceEvent[]; total: number; page: number; pageSize: number }> {
      let events = Array.from(mockStore.events.values()).filter((e) => e.deviceId === options.deviceId);

      if (options.eventType) {
        events = events.filter((e) => e.eventType === options.eventType);
      }
      if (options.startDate) {
        events = events.filter((e) => e.startTime >= options.startDate!);
      }
      if (options.endDate) {
        events = events.filter((e) => e.startTime <= options.endDate!);
      }

      const page = options.page ?? 1;
      const pageSize = options.pageSize ?? 20;
      const start = (page - 1) * pageSize;
      const data = events.slice(start, start + pageSize);
      return { data, total: events.length, page, pageSize };
    },

    async findAllForUser(options: {
      userId: string;
      deviceId?: string;
      eventType?: string;
      startDate?: Date;
      endDate?: Date;
      search?: string;
      page?: number;
      pageSize?: number;
    }): Promise<{ data: (DeviceEvent & { deviceName: string | null })[]; total: number; page: number; pageSize: number }> {
      // Get all devices for user
      const userDevices = Array.from(mockStore.devices.values()).filter((d) => d.userId === options.userId);
      const userDeviceIds = new Set(userDevices.map((d) => d.id));
      const deviceNameMap = new Map(userDevices.map((d) => [d.id, d.name]));

      let events = Array.from(mockStore.events.values()).filter((e) => userDeviceIds.has(e.deviceId));

      if (options.deviceId) {
        events = events.filter((e) => e.deviceId === options.deviceId);
      }
      if (options.eventType) {
        events = events.filter((e) => e.eventType === options.eventType);
      }
      if (options.startDate) {
        events = events.filter((e) => e.startTime >= options.startDate!);
      }
      if (options.endDate) {
        events = events.filter((e) => e.startTime <= options.endDate!);
      }
      if (options.search) {
        const searchLower = options.search.toLowerCase();
        events = events.filter(
          (e) =>
            e.description.toLowerCase().includes(searchLower) ||
            e.createdBy.toLowerCase().includes(searchLower)
        );
      }

      const page = options.page ?? 1;
      const pageSize = options.pageSize ?? 20;
      const start = (page - 1) * pageSize;
      const data = events.slice(start, start + pageSize).map((e) => ({
        ...e,
        deviceName: deviceNameMap.get(e.deviceId) ?? null,
      }));
      return { data, total: events.length, page, pageSize };
    },

    async findByIdForUser(id: string, userId: string): Promise<(DeviceEvent & { deviceName: string | null }) | null> {
      const event = mockStore.events.get(id);
      if (!event) return null;

      // Check if user owns the device
      const device = mockStore.devices.get(event.deviceId);
      if (!device || device.userId !== userId) return null;

      return getEventWithDeviceName(event);
    },

    async create(data: NewDeviceEvent): Promise<DeviceEvent> {
      const event: DeviceEvent = {
        id: data.id,
        deviceId: data.deviceId,
        eventType: data.eventType,
        description: data.description,
        startTime: data.startTime,
        duration: data.duration,
        metadata: data.metadata ?? {},
        createdBy: data.createdBy,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.events.set(event.id, event);
      return event;
    },

    async update(
      id: string,
      deviceId: string,
      data: Partial<Omit<DeviceEvent, "id" | "createdAt" | "deviceId" | "createdBy">>
    ): Promise<DeviceEvent | null> {
      const event = mockStore.events.get(id);
      if (!event || event.deviceId !== deviceId) {
        return null;
      }
      const updated = { ...event, ...data, updatedAt: new Date() };
      mockStore.events.set(id, updated);
      return updated;
    },

    async updateForUser(
      id: string,
      userId: string,
      data: Partial<Omit<DeviceEvent, "id" | "createdAt" | "deviceId" | "createdBy">>
    ): Promise<(DeviceEvent & { deviceName: string | null }) | null> {
      const event = mockStore.events.get(id);
      if (!event) return null;

      // Check if user owns the device
      const device = mockStore.devices.get(event.deviceId);
      if (!device || device.userId !== userId) return null;

      const updated = { ...event, ...data, updatedAt: new Date() };
      mockStore.events.set(id, updated);
      return getEventWithDeviceName(updated);
    },

    async delete(id: string, deviceId: string): Promise<boolean> {
      const event = mockStore.events.get(id);
      if (!event || event.deviceId !== deviceId) {
        return false;
      }
      return mockStore.events.delete(id);
    },

    async deleteForUser(id: string, userId: string): Promise<boolean> {
      const event = mockStore.events.get(id);
      if (!event) return false;

      // Check if user owns the device
      const device = mockStore.devices.get(event.deviceId);
      if (!device || device.userId !== userId) return false;

      return mockStore.events.delete(id);
    },
  };
}

/**
 * Create a mock layout repository
 */
export function createMockLayoutRepository() {
  return {
    async findById(id: string): Promise<Layout | null> {
      return mockStore.layouts.get(id) ?? null;
    },

    async findByIdForUser(id: string, userId: string): Promise<Layout | null> {
      const layout = mockStore.layouts.get(id);
      if (!layout || layout.userId !== userId) {
        return null;
      }
      return layout;
    },

    async findAllForUser(userId: string): Promise<Layout[]> {
      return Array.from(mockStore.layouts.values()).filter((l) => l.userId === userId);
    },

    async create(data: NewLayout): Promise<Layout> {
      const layout: Layout = {
        id: data.id,
        userId: data.userId,
        name: data.name,
        permission: data.permission ?? "CREATOR_WRITE",
        data: data.data,
        savedAt: data.savedAt,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.layouts.set(layout.id, layout);
      return layout;
    },

    async update(id: string, data: Partial<Omit<Layout, "id" | "createdAt" | "userId">>): Promise<Layout | null> {
      const layout = mockStore.layouts.get(id);
      if (!layout) {
        return null;
      }
      const updated = { ...layout, ...data, updatedAt: new Date() };
      mockStore.layouts.set(id, updated);
      return updated;
    },

    async delete(id: string): Promise<boolean> {
      return mockStore.layouts.delete(id);
    },
  };
}

/**
 * Create a mock organization repository
 */
export function createMockOrgRepository() {
  return {
    async findById(id: string): Promise<Organization | null> {
      return mockStore.organizations.get(id) ?? null;
    },

    async findBySlug(slug: string): Promise<Organization | null> {
      for (const org of mockStore.organizations.values()) {
        if (org.slug === slug) {
          return org;
        }
      }
      return null;
    },

    async findAllForUser(userId: string): Promise<Organization[]> {
      const memberOrgIds = new Set(
        Array.from(mockStore.orgMembers.values())
          .filter((m) => m.userId === userId)
          .map((m) => m.orgId)
      );
      return Array.from(mockStore.organizations.values()).filter((o) => memberOrgIds.has(o.id));
    },

    async create(data: NewOrganization): Promise<Organization> {
      const org: Organization = {
        id: data.id,
        name: data.name,
        slug: data.slug,
        description: data.description ?? null,
        avatar: data.avatar ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.organizations.set(org.id, org);
      return org;
    },

    async update(id: string, data: Partial<Omit<Organization, "id" | "createdAt">>): Promise<Organization | null> {
      const org = mockStore.organizations.get(id);
      if (!org) {
        return null;
      }
      const updated = { ...org, ...data, updatedAt: new Date() };
      mockStore.organizations.set(id, updated);
      return updated;
    },

    async delete(id: string): Promise<boolean> {
      // Also delete all members
      for (const [key, member] of mockStore.orgMembers.entries()) {
        if (member.orgId === id) {
          mockStore.orgMembers.delete(key);
        }
      }
      return mockStore.organizations.delete(id);
    },

    async addMember(data: NewOrgMember): Promise<OrgMember> {
      const member: OrgMember = {
        orgId: data.orgId,
        userId: data.userId,
        role: data.role ?? "member",
        joinedAt: new Date(),
      };
      const key = `${data.orgId}:${data.userId}`;
      mockStore.orgMembers.set(key, member);
      return member;
    },

    async findMember(orgId: string, userId: string): Promise<OrgMember | null> {
      const key = `${orgId}:${userId}`;
      return mockStore.orgMembers.get(key) ?? null;
    },

    async findMembers(orgId: string): Promise<OrgMember[]> {
      return Array.from(mockStore.orgMembers.values()).filter((m) => m.orgId === orgId);
    },

    async updateMemberRole(orgId: string, userId: string, role: string): Promise<OrgMember | null> {
      const key = `${orgId}:${userId}`;
      const member = mockStore.orgMembers.get(key);
      if (!member) {
        return null;
      }
      const updated = { ...member, role: role as "owner" | "admin" | "member" };
      mockStore.orgMembers.set(key, updated);
      return updated;
    },

    async removeMember(orgId: string, userId: string): Promise<boolean> {
      const key = `${orgId}:${userId}`;
      return mockStore.orgMembers.delete(key);
    },
  };
}
