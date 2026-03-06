import { eq, and } from "drizzle-orm";
import { db } from "../db";
import {
  organizations,
  orgMembers,
  users,
  type Organization,
  type NewOrganization,
  type OrgMember,
  type NewOrgMember,
  type OrgRole,
  type User,
} from "../db/schema";

export interface OrgWithRole extends Organization {
  role: OrgRole;
}

export interface MemberWithUser extends OrgMember {
  user: Pick<User, "id" | "email" | "name" | "avatar">;
}

export const orgRepository = {
  /**
   * Find all organizations a user belongs to
   */
  async findByUserId(userId: string): Promise<OrgWithRole[]> {
    const result = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        slug: organizations.slug,
        description: organizations.description,
        avatar: organizations.avatar,
        createdAt: organizations.createdAt,
        updatedAt: organizations.updatedAt,
        role: orgMembers.role,
      })
      .from(organizations)
      .innerJoin(orgMembers, eq(organizations.id, orgMembers.orgId))
      .where(eq(orgMembers.userId, userId));

    return result as OrgWithRole[];
  },

  /**
   * Find organization by ID
   */
  async findById(id: string): Promise<Organization | null> {
    const result = await db.select().from(organizations).where(eq(organizations.id, id));
    return result[0] ?? null;
  },

  /**
   * Find organization by slug
   */
  async findBySlug(slug: string): Promise<Organization | null> {
    const result = await db.select().from(organizations).where(eq(organizations.slug, slug));
    return result[0] ?? null;
  },

  /**
   * Create a new organization
   */
  async create(data: NewOrganization): Promise<Organization> {
    const result = await db.insert(organizations).values(data).returning();
    return result[0]!;
  },

  /**
   * Update organization
   */
  async update(
    id: string,
    data: Partial<Omit<Organization, "id" | "createdAt">>,
  ): Promise<Organization | null> {
    const result = await db
      .update(organizations)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(organizations.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Delete organization
   */
  async delete(id: string): Promise<boolean> {
    const result = await db.delete(organizations).where(eq(organizations.id, id)).returning();
    return result.length > 0;
  },

  // ===== Organization Member Operations =====

  /**
   * Get user's role in an organization
   */
  async getUserRole(orgId: string, userId: string): Promise<OrgRole | null> {
    const result = await db
      .select({ role: orgMembers.role })
      .from(orgMembers)
      .where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));
    return (result[0]?.role as OrgRole) ?? null;
  },

  /**
   * Check if user is member of organization
   */
  async isMember(orgId: string, userId: string): Promise<boolean> {
    const role = await this.getUserRole(orgId, userId);
    return role !== null;
  },

  /**
   * Check if user has admin access (admin or owner)
   */
  async isAdmin(orgId: string, userId: string): Promise<boolean> {
    const role = await this.getUserRole(orgId, userId);
    return role === "admin" || role === "owner";
  },

  /**
   * Check if user is owner
   */
  async isOwner(orgId: string, userId: string): Promise<boolean> {
    const role = await this.getUserRole(orgId, userId);
    return role === "owner";
  },

  /**
   * Get all members of an organization with user details
   */
  async getMembers(orgId: string): Promise<MemberWithUser[]> {
    const result = await db
      .select({
        orgId: orgMembers.orgId,
        userId: orgMembers.userId,
        role: orgMembers.role,
        joinedAt: orgMembers.joinedAt,
        user: {
          id: users.id,
          email: users.email,
          name: users.name,
          avatar: users.avatar,
        },
      })
      .from(orgMembers)
      .innerJoin(users, eq(orgMembers.userId, users.id))
      .where(eq(orgMembers.orgId, orgId));

    return result as MemberWithUser[];
  },

  /**
   * Add member to organization
   */
  async addMember(data: NewOrgMember): Promise<OrgMember> {
    const result = await db.insert(orgMembers).values(data).returning();
    return result[0]!;
  },

  /**
   * Update member role
   */
  async updateMemberRole(
    orgId: string,
    userId: string,
    role: OrgRole,
  ): Promise<OrgMember | null> {
    const result = await db
      .update(orgMembers)
      .set({ role })
      .where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Remove member from organization
   */
  async removeMember(orgId: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(orgMembers)
      .where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)))
      .returning();
    return result.length > 0;
  },

  /**
   * Count members in an organization
   */
  async countMembers(orgId: string): Promise<number> {
    const result = await db
      .select({ userId: orgMembers.userId })
      .from(orgMembers)
      .where(eq(orgMembers.orgId, orgId));
    return result.length;
  },
};
