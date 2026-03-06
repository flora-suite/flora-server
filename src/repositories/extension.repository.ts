import { eq, and, desc } from "drizzle-orm";

import { db } from "../db";
import {
  extensions,
  orgExtensionSettings,
  type Extension,
  type NewExtension,
  type OrgExtensionSetting,
  type NewOrgExtensionSetting,
  type ExtensionStatus,
} from "../db/schema";

export const extensionRepository = {
  /**
   * Find extension by ID
   */
  async findById(id: string): Promise<Extension | null> {
    const result = await db.select().from(extensions).where(eq(extensions.id, id));
    return result[0] ?? null;
  },

  /**
   * Find all extensions for an organization
   */
  async findByOrgId(orgId: string): Promise<Extension[]> {
    return db
      .select()
      .from(extensions)
      .where(eq(extensions.orgId, orgId))
      .orderBy(desc(extensions.createdAt));
  },

  /**
   * Find all extensions by status (for admin review)
   */
  async findByStatus(orgId: string, status: ExtensionStatus): Promise<Extension[]> {
    return db
      .select()
      .from(extensions)
      .where(and(eq(extensions.orgId, orgId), eq(extensions.status, status)))
      .orderBy(desc(extensions.createdAt));
  },

  /**
   * Find all approved extensions for an organization
   */
  async findApproved(orgId: string): Promise<Extension[]> {
    return db
      .select()
      .from(extensions)
      .where(and(eq(extensions.orgId, orgId), eq(extensions.status, "approved")))
      .orderBy(desc(extensions.createdAt));
  },

  /**
   * Create a new extension
   */
  async create(data: NewExtension): Promise<Extension> {
    const result = await db.insert(extensions).values(data).returning();
    return result[0]!;
  },

  /**
   * Update extension status (for admin review)
   */
  async updateStatus(
    id: string,
    status: ExtensionStatus,
    reviewedByUserId: string,
    reviewNote?: string,
  ): Promise<Extension | null> {
    const result = await db
      .update(extensions)
      .set({
        status,
        reviewedByUserId,
        reviewedAt: new Date(),
        reviewNote,
        updatedAt: new Date(),
      })
      .where(eq(extensions.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Delete extension
   */
  async delete(id: string, orgId: string): Promise<boolean> {
    const result = await db
      .delete(extensions)
      .where(and(eq(extensions.id, id), eq(extensions.orgId, orgId)))
      .returning();
    return result.length > 0;
  },
};

export const orgExtensionSettingRepository = {
  /**
   * Get extension settings for an organization
   */
  async findByOrgId(orgId: string): Promise<OrgExtensionSetting[]> {
    return db
      .select()
      .from(orgExtensionSettings)
      .where(eq(orgExtensionSettings.orgId, orgId));
  },

  /**
   * Get setting for a specific extension
   */
  async findByOrgAndExtension(
    orgId: string,
    extensionId: string,
  ): Promise<OrgExtensionSetting | null> {
    const result = await db
      .select()
      .from(orgExtensionSettings)
      .where(
        and(
          eq(orgExtensionSettings.orgId, orgId),
          eq(orgExtensionSettings.extensionId, extensionId),
        ),
      );
    return result[0] ?? null;
  },

  /**
   * Create or update extension setting
   */
  async upsert(data: NewOrgExtensionSetting): Promise<OrgExtensionSetting> {
    const result = await db
      .insert(orgExtensionSettings)
      .values(data)
      .onConflictDoUpdate({
        target: [orgExtensionSettings.orgId, orgExtensionSettings.extensionId],
        set: {
          isDefault: data.isDefault,
          isEnabled: data.isEnabled,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0]!;
  },

  /**
   * Delete extension setting
   */
  async delete(orgId: string, extensionId: string): Promise<boolean> {
    const result = await db
      .delete(orgExtensionSettings)
      .where(
        and(
          eq(orgExtensionSettings.orgId, orgId),
          eq(orgExtensionSettings.extensionId, extensionId),
        ),
      )
      .returning();
    return result.length > 0;
  },

  /**
   * Get default extensions for an organization
   */
  async findDefaults(orgId: string): Promise<OrgExtensionSetting[]> {
    return db
      .select()
      .from(orgExtensionSettings)
      .where(
        and(eq(orgExtensionSettings.orgId, orgId), eq(orgExtensionSettings.isDefault, true)),
      );
  },
};
