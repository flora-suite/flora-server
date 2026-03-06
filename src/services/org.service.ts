import { orgRepository, userRepository, deviceRepository, recordingRepository, eventRepository, layoutRepository } from "../repositories";
import { AppError } from "../middleware";
import { generateId } from "../utils";
import type { Organization, OrgRole } from "../db/schema";
import type {
  CreateOrgInput,
  UpdateOrgInput,
  OrgResponse,
  OrgMemberResponse,
  AddMemberInput,
} from "../types";

function toOrgResponse(org: Organization, role?: OrgRole): OrgResponse {
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    description: org.description,
    avatar: org.avatar,
    role: role,
    createdAt: org.createdAt.toISOString(),
    updatedAt: org.updatedAt.toISOString(),
  };
}

/**
 * Generate URL-friendly slug from organization name
 */
function generateSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^\w\s-]/g, "") // Remove special characters
      .replace(/\s+/g, "-") // Replace spaces with hyphens
      .replace(/-+/g, "-") // Replace multiple hyphens with single
      .slice(0, 50) + // Limit length
    "-" +
    generateId().slice(0, 6)
  ); // Add unique suffix
}

export const orgService = {
  /**
   * Get all organizations for a user
   */
  async getOrgs(userId: string): Promise<OrgResponse[]> {
    const orgs = await orgRepository.findByUserId(userId);
    return orgs.map((o) => toOrgResponse(o, o.role));
  },

  /**
   * Get organization by ID (with permission check)
   */
  async getOrg(orgId: string, userId: string): Promise<OrgResponse> {
    const org = await orgRepository.findById(orgId);
    if (!org) {
      throw new AppError("ORG_NOT_FOUND", "Organization not found", 404);
    }

    const role = await orgRepository.getUserRole(orgId, userId);
    if (!role) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    return toOrgResponse(org, role);
  },

  /**
   * Create a new organization
   */
  async createOrg(userId: string, input: CreateOrgInput): Promise<OrgResponse> {
    // Generate slug
    const slug = input.slug ?? generateSlug(input.name);

    // Check if slug is unique
    const existing = await orgRepository.findBySlug(slug);
    if (existing) {
      throw new AppError("ORG_SLUG_EXISTS", "Organization slug already exists", 409);
    }

    // Create organization
    const org = await orgRepository.create({
      id: generateId(),
      name: input.name,
      slug,
      description: input.description,
      avatar: input.avatar,
    });

    // Add creator as owner
    await orgRepository.addMember({
      orgId: org.id,
      userId,
      role: "owner",
    });

    return toOrgResponse(org, "owner");
  },

  /**
   * Update organization (admin only)
   */
  async updateOrg(
    orgId: string,
    userId: string,
    input: UpdateOrgInput,
  ): Promise<OrgResponse> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, userId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // If slug is being updated, check uniqueness
    if (input.slug) {
      const existing = await orgRepository.findBySlug(input.slug);
      if (existing && existing.id !== orgId) {
        throw new AppError("ORG_SLUG_EXISTS", "Organization slug already exists", 409);
      }
    }

    const org = await orgRepository.update(orgId, input);
    if (!org) {
      throw new AppError("ORG_NOT_FOUND", "Organization not found", 404);
    }

    const role = await orgRepository.getUserRole(orgId, userId);
    return toOrgResponse(org, role ?? undefined);
  },

  /**
   * Check if organization can be deleted (owner only)
   * Returns counts of resources that would block deletion
   */
  async checkCanDelete(
    orgId: string,
    userId: string,
  ): Promise<{
    canDelete: boolean;
    counts: {
      devices: number;
      recordings: number;
      events: number;
      layouts: number;
    };
    blockers: string[];
  }> {
    const isOwner = await orgRepository.isOwner(orgId, userId);
    if (!isOwner) {
      throw new AppError("ORG_ACCESS_DENIED", "Only organization owner can delete", 403);
    }

    // Check organization exists
    const org = await orgRepository.findById(orgId);
    if (!org) {
      throw new AppError("ORG_NOT_FOUND", "Organization not found", 404);
    }

    // Get counts for all resources
    const [devicesCount, recordingsCount, eventsCount, layoutsCount] = await Promise.all([
      deviceRepository.countByOrgId(orgId),
      recordingRepository.countByOrgId(orgId),
      eventRepository.countByOrgId(orgId),
      layoutRepository.countByOrgId(orgId),
    ]);

    const blockers: string[] = [];
    if (devicesCount > 0) {
      blockers.push(`${devicesCount} device(s)`);
    }
    if (recordingsCount > 0) {
      blockers.push(`${recordingsCount} recording(s)`);
    }
    if (eventsCount > 0) {
      blockers.push(`${eventsCount} event(s)`);
    }
    if (layoutsCount > 0) {
      blockers.push(`${layoutsCount} layout(s)`);
    }

    return {
      canDelete: blockers.length === 0,
      counts: {
        devices: devicesCount,
        recordings: recordingsCount,
        events: eventsCount,
        layouts: layoutsCount,
      },
      blockers,
    };
  },

  /**
   * Delete organization (owner only)
   */
  async deleteOrg(orgId: string, userId: string): Promise<void> {
    const isOwner = await orgRepository.isOwner(orgId, userId);
    if (!isOwner) {
      throw new AppError("ORG_ACCESS_DENIED", "Only organization owner can delete", 403);
    }

    const deleted = await orgRepository.delete(orgId);
    if (!deleted) {
      throw new AppError("ORG_NOT_FOUND", "Organization not found", 404);
    }
  },

  /**
   * Get organization members (member can view)
   */
  async getMembers(orgId: string, userId: string): Promise<OrgMemberResponse[]> {
    // Check membership
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    const members = await orgRepository.getMembers(orgId);
    return members.map((m) => ({
      userId: m.userId,
      email: m.user.email,
      name: m.user.name,
      avatar: m.user.avatar,
      role: m.role as OrgRole,
      joinedAt: m.joinedAt.toISOString(),
    }));
  },

  /**
   * Add member to organization (admin only)
   */
  async addMember(
    orgId: string,
    adminUserId: string,
    input: AddMemberInput,
  ): Promise<OrgMemberResponse> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, adminUserId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // Find user by email
    const user = await userRepository.findByEmail(input.email);
    if (!user) {
      throw new AppError("USER_NOT_FOUND", "User not found", 404);
    }

    // Check if already a member
    const existingRole = await orgRepository.getUserRole(orgId, user.id);
    if (existingRole) {
      throw new AppError("ORG_MEMBER_EXISTS", "User is already a member", 409);
    }

    // Cannot add someone as owner
    const role = input.role === "owner" ? "admin" : input.role;

    const member = await orgRepository.addMember({
      orgId,
      userId: user.id,
      role,
    });

    return {
      userId: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      role: member.role as OrgRole,
      joinedAt: member.joinedAt.toISOString(),
    };
  },

  /**
   * Update member role (admin only, cannot change owner)
   */
  async updateMemberRole(
    orgId: string,
    adminUserId: string,
    targetUserId: string,
    role: OrgRole,
  ): Promise<OrgMemberResponse> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, adminUserId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // Cannot change owner's role
    const targetRole = await orgRepository.getUserRole(orgId, targetUserId);
    if (!targetRole) {
      throw new AppError("ORG_MEMBER_NOT_FOUND", "Member not found", 404);
    }
    if (targetRole === "owner") {
      throw new AppError("ORG_CANNOT_CHANGE_OWNER", "Cannot change owner's role", 403);
    }

    // Cannot promote to owner
    if (role === "owner") {
      throw new AppError("ORG_CANNOT_PROMOTE_OWNER", "Cannot promote to owner", 403);
    }

    const member = await orgRepository.updateMemberRole(orgId, targetUserId, role);
    if (!member) {
      throw new AppError("ORG_MEMBER_NOT_FOUND", "Member not found", 404);
    }

    const user = await userRepository.findById(targetUserId);

    return {
      userId: targetUserId,
      email: user?.email ?? "",
      name: user?.name ?? null,
      avatar: user?.avatar ?? null,
      role: member.role as OrgRole,
      joinedAt: member.joinedAt.toISOString(),
    };
  },

  /**
   * Remove member from organization (admin only)
   */
  async removeMember(
    orgId: string,
    adminUserId: string,
    targetUserId: string,
  ): Promise<void> {
    // Check admin access (or user removing themselves)
    const isAdmin = await orgRepository.isAdmin(orgId, adminUserId);
    const isSelf = adminUserId === targetUserId;

    if (!isAdmin && !isSelf) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // Cannot remove owner
    const targetRole = await orgRepository.getUserRole(orgId, targetUserId);
    if (!targetRole) {
      throw new AppError("ORG_MEMBER_NOT_FOUND", "Member not found", 404);
    }
    if (targetRole === "owner") {
      throw new AppError(
        "ORG_CANNOT_REMOVE_OWNER",
        "Cannot remove organization owner. Transfer ownership first.",
        403,
      );
    }

    const removed = await orgRepository.removeMember(orgId, targetUserId);
    if (!removed) {
      throw new AppError("ORG_MEMBER_NOT_FOUND", "Member not found", 404);
    }
  },

  /**
   * Transfer ownership (owner only)
   */
  async transferOwnership(
    orgId: string,
    currentOwnerId: string,
    newOwnerId: string,
  ): Promise<void> {
    // Check current owner
    const isOwner = await orgRepository.isOwner(orgId, currentOwnerId);
    if (!isOwner) {
      throw new AppError("ORG_ACCESS_DENIED", "Only owner can transfer ownership", 403);
    }

    // Check new owner is member
    const newOwnerRole = await orgRepository.getUserRole(orgId, newOwnerId);
    if (!newOwnerRole) {
      throw new AppError("ORG_MEMBER_NOT_FOUND", "Target user is not a member", 404);
    }

    // Transfer ownership
    await orgRepository.updateMemberRole(orgId, newOwnerId, "owner");
    await orgRepository.updateMemberRole(orgId, currentOwnerId, "admin");
  },

  /**
   * Get storage statistics for organization
   */
  async getStorageStats(
    orgId: string,
    userId: string,
  ): Promise<{
    totalBytes: number;
    recordingsCount: number;
  }> {
    // Check membership
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    const [totalBytes, recordingsCount] = await Promise.all([
      recordingRepository.getTotalStorageByOrgId(orgId),
      recordingRepository.countByOrgId(orgId),
    ]);

    return {
      totalBytes,
      recordingsCount,
    };
  },
};
