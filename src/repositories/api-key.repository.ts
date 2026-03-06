import { eq, and } from "drizzle-orm";

import { db } from "../db";
import { apiKeys, type ApiKey, type NewApiKey } from "../db/schema";

export const apiKeyRepository = {
  /**
   * Find API key by ID
   */
  async findById(id: string): Promise<ApiKey | null> {
    const result = await db.select().from(apiKeys).where(eq(apiKeys.id, id));
    return result[0] ?? null;
  },

  /**
   * Find API key by key hash
   */
  async findByKeyHash(keyHash: string): Promise<ApiKey | null> {
    const result = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, keyHash));
    return result[0] ?? null;
  },

  /**
   * Find all API keys for an organization
   */
  async findByOrgId(orgId: string): Promise<ApiKey[]> {
    return db.select().from(apiKeys).where(eq(apiKeys.orgId, orgId));
  },

  /**
   * Create a new API key
   */
  async create(data: NewApiKey): Promise<ApiKey> {
    const result = await db.insert(apiKeys).values(data).returning();
    return result[0]!;
  },

  /**
   * Update last used timestamp
   */
  async updateLastUsed(id: string): Promise<void> {
    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, id));
  },

  /**
   * Delete API key
   */
  async delete(id: string, orgId: string): Promise<boolean> {
    const result = await db
      .delete(apiKeys)
      .where(and(eq(apiKeys.id, id), eq(apiKeys.orgId, orgId)))
      .returning();
    return result.length > 0;
  },
};
