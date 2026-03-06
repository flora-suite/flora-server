import { eq, and, sql, isNull, or } from "drizzle-orm";
import { db } from "../db";
import { layouts, type Layout, type NewLayout } from "../db/schema";
import { orgMembers } from "../db/schema/organizations";

export const layoutRepository = {
  /**
   * Find all personal layouts for a user (orgId is null)
   */
  async findPersonalLayouts(userId: string): Promise<Layout[]> {
    return db
      .select()
      .from(layouts)
      .where(and(eq(layouts.userId, userId), isNull(layouts.orgId)));
  },

  /**
   * Find all layouts for an organization that user has access to
   * Returns layouts where:
   * - orgId matches and user is a member of the org
   * - OR permission is ORG_READ/ORG_WRITE (org members can view)
   * - OR userId matches (creator can always see their own)
   */
  async findByOrgId(orgId: string, userId: string): Promise<Layout[]> {
    // First check if user is a member of the org
    const membership = await db
      .select()
      .from(orgMembers)
      .where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));

    if (membership.length === 0) {
      // User is not a member, return empty
      return [];
    }

    // User is a member, return all org layouts
    return db.select().from(layouts).where(eq(layouts.orgId, orgId));
  },

  /**
   * Find all layouts for a user (legacy - returns both personal and org layouts)
   * @deprecated Use findPersonalLayouts or findByOrgId instead
   */
  async findByUserId(userId: string): Promise<Layout[]> {
    return db.select().from(layouts).where(eq(layouts.userId, userId));
  },

  /**
   * Find layout by ID
   */
  async findById(id: string): Promise<Layout | null> {
    const result = await db.select().from(layouts).where(eq(layouts.id, id));
    return result[0] ?? null;
  },

  /**
   * Find layout by ID with access check
   * User can access if:
   * - They are the creator (userId matches)
   * - OR layout belongs to an org they are a member of
   */
  async findByIdWithAccess(id: string, userId: string): Promise<Layout | null> {
    const layout = await this.findById(id);
    if (!layout) {
      return null;
    }

    // Creator always has access
    if (layout.userId === userId) {
      return layout;
    }

    // Check org membership if layout belongs to an org
    if (layout.orgId) {
      const membership = await db
        .select()
        .from(orgMembers)
        .where(and(eq(orgMembers.orgId, layout.orgId), eq(orgMembers.userId, userId)));

      if (membership.length > 0) {
        return layout;
      }
    }

    return null;
  },

  /**
   * Find layout by ID and user ID (ensures ownership)
   */
  async findByIdAndUserId(id: string, userId: string): Promise<Layout | null> {
    const result = await db
      .select()
      .from(layouts)
      .where(and(eq(layouts.id, id), eq(layouts.userId, userId)));
    return result[0] ?? null;
  },

  /**
   * Create a new layout
   */
  async create(data: NewLayout): Promise<Layout> {
    const result = await db.insert(layouts).values(data).returning();
    return result[0]!;
  },

  /**
   * Update layout
   */
  async update(
    id: string,
    userId: string,
    data: Partial<Omit<Layout, "id" | "userId" | "createdAt">>
  ): Promise<Layout | null> {
    const result = await db
      .update(layouts)
      .set({ ...data, updatedAt: new Date() })
      .where(and(eq(layouts.id, id), eq(layouts.userId, userId)))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Update layout with permission check
   * Allows update if user is creator OR has ORG_WRITE permission in org
   */
  async updateWithPermission(
    id: string,
    userId: string,
    data: Partial<Omit<Layout, "id" | "userId" | "createdAt">>
  ): Promise<Layout | null> {
    const layout = await this.findById(id);
    if (!layout) {
      return null;
    }

    // Creator can always update
    if (layout.userId === userId) {
      const result = await db
        .update(layouts)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(layouts.id, id))
        .returning();
      return result[0] ?? null;
    }

    // Check if layout belongs to an org and user is a member with write access
    if (layout.orgId && layout.permission === "ORG_WRITE") {
      const membership = await db
        .select()
        .from(orgMembers)
        .where(and(eq(orgMembers.orgId, layout.orgId), eq(orgMembers.userId, userId)));

      if (membership.length > 0) {
        const result = await db
          .update(layouts)
          .set({ ...data, updatedAt: new Date() })
          .where(eq(layouts.id, id))
          .returning();
        return result[0] ?? null;
      }
    }

    return null;
  },

  /**
   * Delete layout
   */
  async delete(id: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(layouts)
      .where(and(eq(layouts.id, id), eq(layouts.userId, userId)))
      .returning();
    return result.length > 0;
  },

  /**
   * Delete layout with permission check
   * Only creator can delete layouts
   */
  async deleteWithPermission(id: string, userId: string): Promise<boolean> {
    // Only the creator can delete a layout
    const result = await db
      .delete(layouts)
      .where(and(eq(layouts.id, id), eq(layouts.userId, userId)))
      .returning();
    return result.length > 0;
  },

  /**
   * Delete all layouts for a user
   */
  async deleteAllByUserId(userId: string): Promise<void> {
    await db.delete(layouts).where(eq(layouts.userId, userId));
  },

  /**
   * Count layouts by organization ID
   */
  async countByOrgId(orgId: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(layouts)
      .where(eq(layouts.orgId, orgId));
    return result[0]?.count ?? 0;
  },
};
