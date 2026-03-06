import { eq, and, lt } from "drizzle-orm";
import { db } from "../db";
import {
  deviceRegistrationRequests,
  type DeviceRegistrationRequest,
  type NewDeviceRegistrationRequest,
} from "../db/schema";

export const deviceRegistrationRepository = {
  /**
   * Create a new registration request
   */
  async create(data: NewDeviceRegistrationRequest): Promise<DeviceRegistrationRequest> {
    const result = await db
      .insert(deviceRegistrationRequests)
      .values(data)
      .returning();
    return result[0]!;
  },

  /**
   * Find registration request by code
   */
  async findByCode(code: string): Promise<DeviceRegistrationRequest | null> {
    const result = await db
      .select()
      .from(deviceRegistrationRequests)
      .where(eq(deviceRegistrationRequests.code, code));
    return result[0] ?? null;
  },

  /**
   * Find pending registration request by code (not expired)
   */
  async findPendingByCode(code: string): Promise<DeviceRegistrationRequest | null> {
    const now = new Date();
    const result = await db
      .select()
      .from(deviceRegistrationRequests)
      .where(
        and(
          eq(deviceRegistrationRequests.code, code),
          eq(deviceRegistrationRequests.status, "pending")
        )
      );

    const request = result[0];
    if (!request) {
      return null;
    }

    // Check if expired
    if (request.expiresAt < now) {
      // Mark as expired
      await this.updateStatus(request.id, "expired");
      return null;
    }

    return request;
  },

  /**
   * Find registration request by machine ID that is still pending
   */
  async findPendingByMachineId(
    machineId: string
  ): Promise<DeviceRegistrationRequest | null> {
    const now = new Date();
    const result = await db
      .select()
      .from(deviceRegistrationRequests)
      .where(
        and(
          eq(deviceRegistrationRequests.machineId, machineId),
          eq(deviceRegistrationRequests.status, "pending")
        )
      );

    const request = result[0];
    if (!request) {
      return null;
    }

    // Check if expired
    if (request.expiresAt < now) {
      await this.updateStatus(request.id, "expired");
      return null;
    }

    return request;
  },

  /**
   * Update registration request status
   */
  async updateStatus(
    id: string,
    status: "pending" | "completed" | "expired"
  ): Promise<DeviceRegistrationRequest | null> {
    const result = await db
      .update(deviceRegistrationRequests)
      .set({
        status,
        completedAt: status === "completed" ? new Date() : undefined,
      })
      .where(eq(deviceRegistrationRequests.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Complete registration with user confirmation data
   */
  async complete(
    id: string,
    data: {
      userId: string;
      organizationId?: string;
      deviceName: string;
      deviceType: string;
      watchPaths?: string[];
      deviceId: string;
      deviceToken: string;
    }
  ): Promise<DeviceRegistrationRequest | null> {
    const result = await db
      .update(deviceRegistrationRequests)
      .set({
        userId: data.userId,
        organizationId: data.organizationId,
        deviceName: data.deviceName,
        deviceType: data.deviceType,
        watchPaths: data.watchPaths ? JSON.stringify(data.watchPaths) : undefined,
        deviceId: data.deviceId,
        deviceToken: data.deviceToken,
        status: "completed",
        completedAt: new Date(),
      })
      .where(eq(deviceRegistrationRequests.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Clean up expired registration requests (called periodically)
   */
  async cleanupExpired(): Promise<number> {
    const now = new Date();
    const result = await db
      .update(deviceRegistrationRequests)
      .set({ status: "expired" })
      .where(
        and(
          eq(deviceRegistrationRequests.status, "pending"),
          lt(deviceRegistrationRequests.expiresAt, now)
        )
      )
      .returning();
    return result.length;
  },

  /**
   * Delete old completed/expired requests (older than 7 days)
   */
  async deleteOld(): Promise<number> {
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const result = await db
      .delete(deviceRegistrationRequests)
      .where(lt(deviceRegistrationRequests.createdAt, cutoff))
      .returning();
    return result.length;
  },
};
