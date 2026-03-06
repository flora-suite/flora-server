import { eq, and, desc, sql, lt, gte, lte, or, isNull } from "drizzle-orm";
import { db } from "../db";
import {
  recordings,
  uploadSessions,
  devices,
  type Recording,
  type NewRecording,
  type UploadSession,
  type NewUploadSession,
  type UploadedChunk,
} from "../db/schema";

export interface RecordingListOptions {
  userId: string;
  orgId?: string;
  deviceId?: string;
  status?: "uploading" | "processing" | "ready" | "error";
  startTime?: Date;
  endTime?: Date;
  page?: number;
  pageSize?: number;
}

export interface RecordingWithDevice extends Recording {
  deviceName: string | null;
}

export interface RecordingListResult {
  data: RecordingWithDevice[];
  total: number;
  page: number;
  pageSize: number;
}

export const recordingRepository = {
  // ===== Recordings =====

  /**
   * Find all recordings for a user
   */
  async findAll(options: RecordingListOptions): Promise<RecordingListResult> {
    const { userId, orgId, deviceId, status, startTime, endTime, page = 1, pageSize = 20 } = options;
    const offset = (page - 1) * pageSize;

    const conditions = [eq(recordings.userId, userId)];

    // Filter by organization: if orgId provided, find org recordings; otherwise find personal recordings
    if (orgId != null) {
      conditions.push(eq(recordings.orgId, orgId));
    } else {
      conditions.push(sql`${recordings.orgId} IS NULL`);
    }

    if (deviceId) {
      conditions.push(eq(recordings.deviceId, deviceId));
    }

    if (status) {
      conditions.push(eq(recordings.status, status));
    }

    // Time range filter: find recordings that overlap with the given range
    // A recording overlaps if: recording.endTime >= startTime AND recording.startTime <= endTime
    // Also include recordings where startTime/endTime is NULL (no time info available)
    if (startTime) {
      const timeCondition = or(gte(recordings.endTime, startTime), isNull(recordings.endTime));
      if (timeCondition) {
        conditions.push(timeCondition);
      }
    }
    if (endTime) {
      const timeCondition = or(lte(recordings.startTime, endTime), isNull(recordings.startTime));
      if (timeCondition) {
        conditions.push(timeCondition);
      }
    }

    const whereClause = and(...conditions);

    const countResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(recordings)
      .where(whereClause);
    const total = countResult[0]?.count ?? 0;

    const data = await db
      .select({
        id: recordings.id,
        deviceId: recordings.deviceId,
        name: recordings.name,
        format: recordings.format,
        size: recordings.size,
        checksum: recordings.checksum,
        status: recordings.status,
        errorMessage: recordings.errorMessage,
        duration: recordings.duration,
        messageCount: recordings.messageCount,
        topicCount: recordings.topicCount,
        startTime: recordings.startTime,
        endTime: recordings.endTime,
        topics: recordings.topics,
        storagePath: recordings.storagePath,
        storageUrl: recordings.storageUrl,
        userId: recordings.userId,
        orgId: recordings.orgId,
        createdAt: recordings.createdAt,
        updatedAt: recordings.updatedAt,
        deviceName: devices.name,
      })
      .from(recordings)
      .leftJoin(devices, eq(recordings.deviceId, devices.id))
      .where(whereClause)
      .orderBy(desc(recordings.createdAt))
      .limit(pageSize)
      .offset(offset);

    return { data, total, page, pageSize };
  },

  /**
   * Find recording by ID
   */
  async findById(id: string): Promise<Recording | null> {
    const result = await db.select().from(recordings).where(eq(recordings.id, id));
    return result[0] ?? null;
  },

  /**
   * Find recording by ID and user ID
   */
  async findByIdAndUserId(id: string, userId: string): Promise<RecordingWithDevice | null> {
    const result = await db
      .select({
        id: recordings.id,
        deviceId: recordings.deviceId,
        name: recordings.name,
        format: recordings.format,
        size: recordings.size,
        checksum: recordings.checksum,
        status: recordings.status,
        errorMessage: recordings.errorMessage,
        duration: recordings.duration,
        messageCount: recordings.messageCount,
        topicCount: recordings.topicCount,
        startTime: recordings.startTime,
        endTime: recordings.endTime,
        topics: recordings.topics,
        storagePath: recordings.storagePath,
        storageUrl: recordings.storageUrl,
        userId: recordings.userId,
        orgId: recordings.orgId,
        createdAt: recordings.createdAt,
        updatedAt: recordings.updatedAt,
        deviceName: devices.name,
      })
      .from(recordings)
      .leftJoin(devices, eq(recordings.deviceId, devices.id))
      .where(and(eq(recordings.id, id), eq(recordings.userId, userId)));
    return result[0] ?? null;
  },

  /**
   * Create a new recording
   */
  async create(data: NewRecording): Promise<Recording> {
    const result = await db.insert(recordings).values(data).returning();
    return result[0]!;
  },

  /**
   * Update recording
   */
  async update(
    id: string,
    data: Partial<Omit<Recording, "id" | "createdAt">>
  ): Promise<Recording | null> {
    const result = await db
      .update(recordings)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(recordings.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Delete recording
   */
  async delete(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(recordings)
      .where(and(eq(recordings.id, id), eq(recordings.userId, userId)))
      .returning();
    return result.length > 0;
  },

  // ===== Upload Sessions =====

  /**
   * Create upload session
   */
  async createSession(data: NewUploadSession): Promise<UploadSession> {
    const result = await db.insert(uploadSessions).values(data).returning();
    return result[0]!;
  },

  /**
   * Find upload session by ID
   */
  async findSessionById(id: string): Promise<UploadSession | null> {
    const result = await db
      .select()
      .from(uploadSessions)
      .where(eq(uploadSessions.id, id));
    return result[0] ?? null;
  },

  /**
   * Find upload session by ID and device ID
   */
  async findSessionByIdAndDeviceId(
    id: string,
    deviceId: string
  ): Promise<UploadSession | null> {
    const result = await db
      .select()
      .from(uploadSessions)
      .where(
        and(eq(uploadSessions.id, id), eq(uploadSessions.deviceId, deviceId))
      );
    return result[0] ?? null;
  },

  /**
   * Update upload session
   */
  async updateSession(
    id: string,
    data: Partial<Omit<UploadSession, "id" | "createdAt">>
  ): Promise<UploadSession | null> {
    const result = await db
      .update(uploadSessions)
      .set(data)
      .where(eq(uploadSessions.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Add uploaded chunk to session
   */
  async addUploadedChunk(
    sessionId: string,
    chunk: UploadedChunk
  ): Promise<UploadSession | null> {
    const session = await this.findSessionById(sessionId);
    if (!session) return null;

    const chunks = session.uploadedChunks ?? [];
    // Replace if exists, otherwise add
    const existingIndex = chunks.findIndex((c) => c.index === chunk.index);
    if (existingIndex >= 0) {
      chunks[existingIndex] = chunk;
    } else {
      chunks.push(chunk);
    }

    return this.updateSession(sessionId, {
      uploadedChunks: chunks,
      status: "uploading",
    });
  },

  /**
   * Delete upload session
   */
  async deleteSession(id: string): Promise<boolean> {
    const result = await db
      .delete(uploadSessions)
      .where(eq(uploadSessions.id, id))
      .returning();
    return result.length > 0;
  },

  /**
   * Delete expired sessions
   */
  async deleteExpiredSessions(): Promise<number> {
    const result = await db
      .delete(uploadSessions)
      .where(lt(uploadSessions.expiresAt, new Date()))
      .returning();
    return result.length;
  },

  /**
   * Find sessions by device ID
   */
  async findSessionsByDeviceId(deviceId: string): Promise<UploadSession[]> {
    return db
      .select()
      .from(uploadSessions)
      .where(eq(uploadSessions.deviceId, deviceId));
  },

  /**
   * Count recordings by organization ID
   */
  async countByOrgId(orgId: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(recordings)
      .where(eq(recordings.orgId, orgId));
    return result[0]?.count ?? 0;
  },

  /**
   * Calculate total storage used by organization
   */
  async getTotalStorageByOrgId(orgId: string): Promise<number> {
    const result = await db
      .select({ total: sql<string>`COALESCE(SUM(${recordings.size}), 0)` })
      .from(recordings)
      .where(eq(recordings.orgId, orgId));
    return parseInt(result[0]?.total ?? "0", 10);
  },
};
