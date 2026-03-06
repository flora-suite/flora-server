import { eq, and, like, or, desc, sql } from "drizzle-orm";
import { db } from "../db";
import { devices, deviceTopics, type Device, type NewDevice, type DeviceTopic, type NewDeviceTopic } from "../db/schema";

export interface DeviceListOptions {
  userId: string;
  orgId?: string;
  search?: string;
  status?: "online" | "offline" | "error";
  page?: number;
  pageSize?: number;
}

export interface DeviceListResult {
  data: Device[];
  total: number;
  page: number;
  pageSize: number;
}

export const deviceRepository = {
  /**
   * Find all devices for a user (optionally filtered)
   * If orgId is provided, find devices belonging to that organization
   * If orgId is null/undefined, find devices belonging to the user personally (no org)
   */
  async findAll(options: DeviceListOptions): Promise<DeviceListResult> {
    const { userId, orgId, search, status, page = 1, pageSize = 20 } = options;
    const offset = (page - 1) * pageSize;

    // Build where conditions
    const conditions = [eq(devices.userId, userId)];

    // Filter by organization: if orgId provided, find org devices; otherwise find personal devices
    if (orgId != null) {
      conditions.push(eq(devices.orgId, orgId));
    } else {
      conditions.push(sql`${devices.orgId} IS NULL`);
    }

    if (status) {
      conditions.push(eq(devices.status, status));
    }

    if (search) {
      const searchPattern = `%${search}%`;
      conditions.push(
        or(
          like(devices.name, searchPattern),
          like(devices.type, searchPattern),
          like(devices.ipAddress, searchPattern)
        )!
      );
    }

    const whereClause = and(...conditions);

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(devices)
      .where(whereClause);
    const total = countResult[0]?.count ?? 0;

    // Get paginated data
    const data = await db
      .select()
      .from(devices)
      .where(whereClause)
      .orderBy(desc(devices.createdAt))
      .limit(pageSize)
      .offset(offset);

    return {
      data,
      total,
      page,
      pageSize,
    };
  },

  /**
   * Find device by ID
   */
  async findById(id: string): Promise<Device | null> {
    const result = await db.select().from(devices).where(eq(devices.id, id));
    return result[0] ?? null;
  },

  /**
   * Find device by ID and user ID (ensures ownership)
   */
  async findByIdAndUserId(id: string, userId: string): Promise<Device | null> {
    const result = await db
      .select()
      .from(devices)
      .where(and(eq(devices.id, id), eq(devices.userId, userId)));
    return result[0] ?? null;
  },

  /**
   * Find device by device token
   */
  async findByDeviceToken(token: string): Promise<Device | null> {
    const result = await db
      .select()
      .from(devices)
      .where(eq(devices.deviceToken, token));
    return result[0] ?? null;
  },

  /**
   * Find device by machineId and userId
   */
  async findByMachineIdAndUserId(machineId: string, userId: string): Promise<Device | null> {
    const result = await db
      .select()
      .from(devices)
      .where(and(eq(devices.machineId, machineId), eq(devices.userId, userId)));
    return result[0] ?? null;
  },

  /**
   * Create a new device
   */
  async create(data: NewDevice): Promise<Device> {
    const result = await db.insert(devices).values(data).returning();
    return result[0]!;
  },

  /**
   * Update device
   */
  async update(
    id: string,
    userId: string,
    data: Partial<Omit<Device, "id" | "userId" | "createdAt">>
  ): Promise<Device | null> {
    const result = await db
      .update(devices)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(devices.id, id), eq(devices.userId, userId)))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Update device by ID only (for agent updates)
   */
  async updateById(
    id: string,
    data: Partial<Omit<Device, "id" | "createdAt">>
  ): Promise<Device | null> {
    const result = await db
      .update(devices)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(devices.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Delete device
   */
  async delete(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(devices)
      .where(and(eq(devices.id, id), eq(devices.userId, userId)))
      .returning();
    return result.length > 0;
  },

  /**
   * Get device topics
   */
  async getTopics(deviceId: string): Promise<DeviceTopic[]> {
    return db.select().from(deviceTopics).where(eq(deviceTopics.deviceId, deviceId));
  },

  /**
   * Update device topics (replace all)
   */
  async updateTopics(deviceId: string, topics: Omit<NewDeviceTopic, "deviceId">[]): Promise<void> {
    // Delete existing topics
    await db.delete(deviceTopics).where(eq(deviceTopics.deviceId, deviceId));

    // Insert new topics
    if (topics.length > 0) {
      await db.insert(deviceTopics).values(
        topics.map((topic) => ({
          ...topic,
          deviceId,
        }))
      );
    }
  },

  /**
   * Count devices by organization ID
   */
  async countByOrgId(orgId: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(devices)
      .where(eq(devices.orgId, orgId));
    return result[0]?.count ?? 0;
  },
};
