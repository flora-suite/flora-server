import { eq, and, desc, gte, lte, sql, like, or, inArray } from "drizzle-orm";
import { db } from "../db";
import { deviceEvents, devices, type DeviceEvent, type NewDeviceEvent } from "../db/schema";

export type EventType = "maintenance" | "upgrade" | "repair" | "replacement" | "inspection" | "other";

export interface EventListOptions {
  deviceId: string;
  eventType?: EventType;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  pageSize?: number;
}

export interface EventListResult {
  data: DeviceEvent[];
  total: number;
  page: number;
  pageSize: number;
}

export interface GlobalEventListOptions {
  userId: string;
  orgId?: string;
  deviceId?: string;
  eventType?: EventType;
  startDate?: Date;
  endDate?: Date;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface EventWithDevice extends DeviceEvent {
  deviceName: string | null;
}

export interface GlobalEventListResult {
  data: EventWithDevice[];
  total: number;
  page: number;
  pageSize: number;
}

export const eventRepository = {
  /**
   * Find all events for a device (optionally filtered)
   */
  async findAll(options: EventListOptions): Promise<EventListResult> {
    const { deviceId, eventType, startDate, endDate, page = 1, pageSize = 20 } = options;
    const offset = (page - 1) * pageSize;

    // Build where conditions
    const conditions = [eq(deviceEvents.deviceId, deviceId)];

    if (eventType) {
      conditions.push(eq(deviceEvents.eventType, eventType));
    }

    if (startDate) {
      conditions.push(gte(deviceEvents.startTime, startDate));
    }

    if (endDate) {
      conditions.push(lte(deviceEvents.startTime, endDate));
    }

    const whereClause = and(...conditions);

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(deviceEvents)
      .where(whereClause);
    const total = countResult[0]?.count ?? 0;

    // Get paginated data
    const data = await db
      .select()
      .from(deviceEvents)
      .where(whereClause)
      .orderBy(desc(deviceEvents.startTime))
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
   * Find event by ID
   */
  async findById(id: string): Promise<DeviceEvent | null> {
    const result = await db.select().from(deviceEvents).where(eq(deviceEvents.id, id));
    return result[0] ?? null;
  },

  /**
   * Find event by ID and device ID (ensures ownership)
   */
  async findByIdAndDeviceId(id: string, deviceId: string): Promise<DeviceEvent | null> {
    const result = await db
      .select()
      .from(deviceEvents)
      .where(and(eq(deviceEvents.id, id), eq(deviceEvents.deviceId, deviceId)));
    return result[0] ?? null;
  },

  /**
   * Create a new event
   */
  async create(data: NewDeviceEvent): Promise<DeviceEvent> {
    const result = await db.insert(deviceEvents).values(data).returning();
    return result[0]!;
  },

  /**
   * Update event
   */
  async update(
    id: string,
    deviceId: string,
    data: Partial<Omit<DeviceEvent, "id" | "deviceId" | "createdAt" | "createdBy">>
  ): Promise<DeviceEvent | null> {
    const result = await db
      .update(deviceEvents)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(deviceEvents.id, id), eq(deviceEvents.deviceId, deviceId)))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Delete event
   */
  async delete(id: string, deviceId: string): Promise<boolean> {
    const result = await db
      .delete(deviceEvents)
      .where(and(eq(deviceEvents.id, id), eq(deviceEvents.deviceId, deviceId)))
      .returning();
    return result.length > 0;
  },

  /**
   * Find all events for a user (across all their devices)
   */
  async findAllForUser(options: GlobalEventListOptions): Promise<GlobalEventListResult> {
    const { userId, orgId, deviceId, eventType, startDate, endDate, search, page = 1, pageSize = 20 } = options;
    const offset = (page - 1) * pageSize;

    // First get all device IDs owned by this user (filtered by org if provided)
    const deviceConditions = [eq(devices.userId, userId)];

    // Filter by organization: if orgId provided, find org devices; otherwise find personal devices
    if (orgId != null) {
      deviceConditions.push(eq(devices.orgId, orgId));
    } else {
      deviceConditions.push(sql`${devices.orgId} IS NULL`);
    }

    const userDevices = await db
      .select({ id: devices.id })
      .from(devices)
      .where(and(...deviceConditions));

    const userDeviceIds = userDevices.map((d) => d.id);

    if (userDeviceIds.length === 0) {
      return { data: [], total: 0, page, pageSize };
    }

    // Build where conditions
    const conditions = [inArray(deviceEvents.deviceId, userDeviceIds)];

    if (deviceId) {
      conditions.push(eq(deviceEvents.deviceId, deviceId));
    }

    if (eventType) {
      conditions.push(eq(deviceEvents.eventType, eventType));
    }

    if (startDate) {
      conditions.push(gte(deviceEvents.startTime, startDate));
    }

    if (endDate) {
      conditions.push(lte(deviceEvents.startTime, endDate));
    }

    if (search) {
      const searchPattern = `%${search}%`;
      const searchCondition = or(
        like(deviceEvents.description, searchPattern),
        like(deviceEvents.createdBy, searchPattern)
      );
      if (searchCondition) {
        conditions.push(searchCondition);
      }
    }

    const whereClause = and(...conditions);

    // Get total count
    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(deviceEvents)
      .where(whereClause);
    const total = countResult[0]?.count ?? 0;

    // Get paginated data with device name
    const data = await db
      .select({
        id: deviceEvents.id,
        deviceId: deviceEvents.deviceId,
        eventType: deviceEvents.eventType,
        description: deviceEvents.description,
        startTime: deviceEvents.startTime,
        duration: deviceEvents.duration,
        metadata: deviceEvents.metadata,
        createdBy: deviceEvents.createdBy,
        createdAt: deviceEvents.createdAt,
        updatedAt: deviceEvents.updatedAt,
        deviceName: devices.name,
      })
      .from(deviceEvents)
      .leftJoin(devices, eq(deviceEvents.deviceId, devices.id))
      .where(whereClause)
      .orderBy(desc(deviceEvents.startTime))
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
   * Find event by ID for a user (ensures user owns the device)
   */
  async findByIdForUser(id: string, userId: string): Promise<EventWithDevice | null> {
    const result = await db
      .select({
        id: deviceEvents.id,
        deviceId: deviceEvents.deviceId,
        eventType: deviceEvents.eventType,
        description: deviceEvents.description,
        startTime: deviceEvents.startTime,
        duration: deviceEvents.duration,
        metadata: deviceEvents.metadata,
        createdBy: deviceEvents.createdBy,
        createdAt: deviceEvents.createdAt,
        updatedAt: deviceEvents.updatedAt,
        deviceName: devices.name,
      })
      .from(deviceEvents)
      .leftJoin(devices, eq(deviceEvents.deviceId, devices.id))
      .where(and(eq(deviceEvents.id, id), eq(devices.userId, userId)));
    return result[0] ?? null;
  },

  /**
   * Update event for a user (ensures user owns the device)
   */
  async updateForUser(
    id: string,
    userId: string,
    data: Partial<Omit<DeviceEvent, "id" | "deviceId" | "createdAt" | "createdBy">>
  ): Promise<EventWithDevice | null> {
    // First verify the user owns the device
    const event = await this.findByIdForUser(id, userId);
    if (!event) {
      return null;
    }

    // Update the event
    await db
      .update(deviceEvents)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(deviceEvents.id, id));

    // Return updated event with device name
    return this.findByIdForUser(id, userId);
  },

  /**
   * Delete event for a user (ensures user owns the device)
   */
  async deleteForUser(id: string, userId: string): Promise<boolean> {
    // First verify the user owns the device
    const event = await this.findByIdForUser(id, userId);
    if (!event) {
      return false;
    }

    const result = await db
      .delete(deviceEvents)
      .where(eq(deviceEvents.id, id))
      .returning();
    return result.length > 0;
  },

  /**
   * Count events by organization ID (through devices)
   */
  async countByOrgId(orgId: string): Promise<number> {
    // Get all device IDs belonging to this organization
    const orgDevices = await db
      .select({ id: devices.id })
      .from(devices)
      .where(eq(devices.orgId, orgId));

    const deviceIds = orgDevices.map((d) => d.id);

    if (deviceIds.length === 0) {
      return 0;
    }

    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(deviceEvents)
      .where(inArray(deviceEvents.deviceId, deviceIds));
    return result[0]?.count ?? 0;
  },
};
