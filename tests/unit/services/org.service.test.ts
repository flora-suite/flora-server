/**
 * Unit tests for org.service.ts
 */

import { describe, test, expect, beforeEach, mock } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import {
  createMockOrgRepository,
  createMockUserRepository,
  resetMockStore,
  getMockStore,
} from "../../mocks";
import {
  createTestOrg,
  createTestOrgMember,
  createTestUser,
} from "../../mocks/factories";
import { generateId } from "../../../src/utils";

// Type for the org service module
type OrgServiceModule = typeof import("../../../src/services/org.service");

// Enhanced mock org repository that matches actual repository interface
function createOrgRepositoryMock() {
  const mockStore = getMockStore();

  return {
    async findById(id: string) {
      return mockStore.organizations.get(id) ?? null;
    },

    async findBySlug(slug: string) {
      for (const org of mockStore.organizations.values()) {
        if (org.slug === slug) {
          return org;
        }
      }
      return null;
    },

    async findByUserId(userId: string) {
      const memberOrgIds = new Set(
        Array.from(mockStore.orgMembers.values())
          .filter((m) => m.userId === userId)
          .map((m) => m.orgId)
      );
      return Array.from(mockStore.organizations.values())
        .filter((o) => memberOrgIds.has(o.id))
        .map((o) => {
          const member = mockStore.orgMembers.get(`${o.id}:${userId}`);
          return { ...o, role: member?.role ?? "member" };
        });
    },

    async create(data: { id: string; name: string; slug: string; description?: string; avatar?: string }) {
      const org = {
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

    async update(id: string, data: Partial<{ name: string; slug: string; description: string; avatar: string }>) {
      const org = mockStore.organizations.get(id);
      if (!org) return null;
      const updated = { ...org, ...data, updatedAt: new Date() };
      mockStore.organizations.set(id, updated);
      return updated;
    },

    async delete(id: string) {
      const deleted = mockStore.organizations.delete(id);
      // Also delete members
      for (const key of mockStore.orgMembers.keys()) {
        if (key.startsWith(`${id}:`)) {
          mockStore.orgMembers.delete(key);
        }
      }
      return deleted;
    },

    async addMember(data: { orgId: string; userId: string; role?: "owner" | "admin" | "member" }) {
      const member = {
        orgId: data.orgId,
        userId: data.userId,
        role: data.role ?? "member",
        joinedAt: new Date(),
      };
      const key = `${data.orgId}:${data.userId}`;
      mockStore.orgMembers.set(key, member);
      return member;
    },

    async getUserRole(orgId: string, userId: string) {
      const key = `${orgId}:${userId}`;
      const member = mockStore.orgMembers.get(key);
      return member?.role ?? null;
    },

    async isOwner(orgId: string, userId: string) {
      const key = `${orgId}:${userId}`;
      const member = mockStore.orgMembers.get(key);
      return member?.role === "owner";
    },

    async isAdmin(orgId: string, userId: string) {
      const key = `${orgId}:${userId}`;
      const member = mockStore.orgMembers.get(key);
      return member?.role === "owner" || member?.role === "admin";
    },

    async isMember(orgId: string, userId: string) {
      const key = `${orgId}:${userId}`;
      return mockStore.orgMembers.has(key);
    },

    async getMembers(orgId: string) {
      const members = Array.from(mockStore.orgMembers.values()).filter((m) => m.orgId === orgId);
      return members.map((m) => {
        const user = mockStore.users.get(m.userId);
        return {
          ...m,
          user: user ?? { id: m.userId, email: "", name: null, avatar: null },
        };
      });
    },

    async updateMemberRole(orgId: string, userId: string, role: "owner" | "admin" | "member") {
      const key = `${orgId}:${userId}`;
      const member = mockStore.orgMembers.get(key);
      if (!member) return null;
      const updated = { ...member, role };
      mockStore.orgMembers.set(key, updated);
      return updated;
    },

    async removeMember(orgId: string, userId: string) {
      const key = `${orgId}:${userId}`;
      return mockStore.orgMembers.delete(key);
    },

    async countMembers(orgId: string) {
      return Array.from(mockStore.orgMembers.values()).filter((m) => m.orgId === orgId).length;
    },
  };
}

describe("OrgService", () => {
  let orgService: OrgServiceModule["orgService"];
  let mockOrgRepository: ReturnType<typeof createOrgRepositoryMock>;
  let mockUserRepository: ReturnType<typeof createMockUserRepository>;

  beforeEach(async () => {
    resetMockStore();
    mockOrgRepository = createOrgRepositoryMock();
    mockUserRepository = createMockUserRepository();

    mock.module("../../../src/repositories", () => ({
      orgRepository: mockOrgRepository,
      userRepository: mockUserRepository,
      deviceRepository: { countByOrgId: async () => 0 },
      recordingRepository: {
        countByOrgId: async () => 0,
        getTotalStorageByOrgId: async () => 0,
      },
      eventRepository: { countByOrgId: async () => 0 },
      layoutRepository: { countByOrgId: async () => 0 },
    }));

    const module = await import("../../../src/services/org.service");
    orgService = module.orgService;
  });

  describe("getOrgs", () => {
    test("should return empty array when user has no orgs", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const result = await orgService.getOrgs(user.id);

      expect(result).toEqual([]);
    });

    test("should return all orgs for user", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org1 = createTestOrg({ name: "Org 1" });
      const org2 = createTestOrg({ name: "Org 2" });
      getMockStore().organizations.set(org1.id, org1);
      getMockStore().organizations.set(org2.id, org2);

      // Add user as member of both orgs
      getMockStore().orgMembers.set(`${org1.id}:${user.id}`, {
        orgId: org1.id,
        userId: user.id,
        role: "owner",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org2.id}:${user.id}`, {
        orgId: org2.id,
        userId: user.id,
        role: "member",
        joinedAt: new Date(),
      });

      const result = await orgService.getOrgs(user.id);

      expect(result.length).toBe(2);
    });
  });

  describe("getOrg", () => {
    test("should return org for member", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg({ name: "Test Org" });
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${user.id}`, {
        orgId: org.id,
        userId: user.id,
        role: "member",
        joinedAt: new Date(),
      });

      const result = await orgService.getOrg(org.id, user.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(org.id);
      expect(result.name).toBe("Test Org");
    });

    test("should throw error for non-existent org", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await orgService.getOrg("nonexistent-id", user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for non-member", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      // User is not a member

      try {
        await orgService.getOrg(org.id, user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_ACCESS_DENIED");
        expect((error as AppError).statusCode).toBe(403);
      }
    });
  });

  describe("createOrg", () => {
    test("should create org and add creator as owner", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const input = {
        name: "New Organization",
        description: "Test description",
      };

      const result = await orgService.createOrg(user.id, input);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe("New Organization");
      expect(result.role).toBe("owner");
    });

    test("should generate slug from name", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const input = {
        name: "My Cool Organization",
      };

      const result = await orgService.createOrg(user.id, input);

      expect(result.slug).toBeDefined();
      expect(result.slug).toContain("my-cool-organization");
    });

    test("should use provided slug", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const input = {
        name: "My Organization",
        slug: "custom-slug",
      };

      const result = await orgService.createOrg(user.id, input);

      expect(result.slug).toBe("custom-slug");
    });

    test("should throw error for duplicate slug", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      // Create existing org with slug
      const existingOrg = createTestOrg({ slug: "existing-slug" });
      getMockStore().organizations.set(existingOrg.id, existingOrg);

      const input = {
        name: "New Org",
        slug: "existing-slug",
      };

      try {
        await orgService.createOrg(user.id, input);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_SLUG_EXISTS");
        expect((error as AppError).statusCode).toBe(409);
      }
    });
  });

  describe("updateOrg", () => {
    test("should update org as admin", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg({ name: "Old Name" });
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${user.id}`, {
        orgId: org.id,
        userId: user.id,
        role: "admin",
        joinedAt: new Date(),
      });

      const result = await orgService.updateOrg(org.id, user.id, { name: "New Name" });

      expect(result.name).toBe("New Name");
    });

    test("should throw error for non-admin", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${user.id}`, {
        orgId: org.id,
        userId: user.id,
        role: "member", // Not admin
        joinedAt: new Date(),
      });

      try {
        await orgService.updateOrg(org.id, user.id, { name: "New Name" });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_ACCESS_DENIED");
      }
    });

    test("should throw error for duplicate slug", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org1 = createTestOrg({ slug: "org-one" });
      const org2 = createTestOrg({ slug: "org-two" });
      getMockStore().organizations.set(org1.id, org1);
      getMockStore().organizations.set(org2.id, org2);
      getMockStore().orgMembers.set(`${org1.id}:${user.id}`, {
        orgId: org1.id,
        userId: user.id,
        role: "owner",
        joinedAt: new Date(),
      });

      try {
        await orgService.updateOrg(org1.id, user.id, { slug: "org-two" });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_SLUG_EXISTS");
      }
    });
  });

  describe("deleteOrg", () => {
    test("should delete org as owner", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${user.id}`, {
        orgId: org.id,
        userId: user.id,
        role: "owner",
        joinedAt: new Date(),
      });

      await orgService.deleteOrg(org.id, user.id);

      expect(getMockStore().organizations.has(org.id)).toBe(false);
    });

    test("should throw error for non-owner", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${user.id}`, {
        orgId: org.id,
        userId: user.id,
        role: "admin", // Not owner
        joinedAt: new Date(),
      });

      try {
        await orgService.deleteOrg(org.id, user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_ACCESS_DENIED");
      }
    });
  });

  describe("getMembers", () => {
    test("should return members for member", async () => {
      const owner = createTestUser({ email: "owner@test.com", name: "Owner" });
      const member = createTestUser({ email: "member@test.com", name: "Member" });
      getMockStore().users.set(owner.id, owner);
      getMockStore().users.set(member.id, member);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${owner.id}`, {
        orgId: org.id,
        userId: owner.id,
        role: "owner",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      const result = await orgService.getMembers(org.id, member.id);

      expect(result.length).toBe(2);
      expect(result.map((m) => m.role)).toContain("owner");
      expect(result.map((m) => m.role)).toContain("member");
    });

    test("should throw error for non-member", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      // User is not a member

      try {
        await orgService.getMembers(org.id, user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_ACCESS_DENIED");
      }
    });
  });

  describe("addMember", () => {
    test("should add member as admin", async () => {
      const admin = createTestUser({ email: "admin@test.com" });
      const newMember = createTestUser({ email: "newmember@test.com", name: "New Member" });
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(newMember.id, newMember);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });

      const result = await orgService.addMember(org.id, admin.id, {
        email: "newmember@test.com",
        role: "member",
      });

      expect(result.email).toBe("newmember@test.com");
      expect(result.role).toBe("member");
    });

    test("should throw error for non-admin", async () => {
      const member = createTestUser({ email: "member@test.com" });
      const newMember = createTestUser({ email: "new@test.com" });
      getMockStore().users.set(member.id, member);
      getMockStore().users.set(newMember.id, newMember);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      try {
        await orgService.addMember(org.id, member.id, {
          email: "new@test.com",
          role: "member",
        });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_ACCESS_DENIED");
      }
    });

    test("should throw error for non-existent user", async () => {
      const admin = createTestUser();
      getMockStore().users.set(admin.id, admin);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });

      try {
        await orgService.addMember(org.id, admin.id, {
          email: "nonexistent@test.com",
          role: "member",
        });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("USER_NOT_FOUND");
      }
    });

    test("should throw error if user already member", async () => {
      const admin = createTestUser({ email: "admin@test.com" });
      const existingMember = createTestUser({ email: "existing@test.com" });
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(existingMember.id, existingMember);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${existingMember.id}`, {
        orgId: org.id,
        userId: existingMember.id,
        role: "member",
        joinedAt: new Date(),
      });

      try {
        await orgService.addMember(org.id, admin.id, {
          email: "existing@test.com",
          role: "member",
        });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_MEMBER_EXISTS");
      }
    });

    test("should downgrade owner role to admin when adding", async () => {
      const admin = createTestUser({ email: "admin@test.com" });
      const newMember = createTestUser({ email: "new@test.com" });
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(newMember.id, newMember);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });

      const result = await orgService.addMember(org.id, admin.id, {
        email: "new@test.com",
        role: "owner", // Try to add as owner
      });

      expect(result.role).toBe("admin"); // Should be downgraded to admin
    });
  });

  describe("updateMemberRole", () => {
    test("should update member role as admin", async () => {
      const admin = createTestUser();
      const member = createTestUser();
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(member.id, member);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      const result = await orgService.updateMemberRole(org.id, admin.id, member.id, "admin");

      expect(result.role).toBe("admin");
    });

    test("should throw error when trying to change owner role", async () => {
      const admin = createTestUser();
      const owner = createTestUser();
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(owner.id, owner);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${owner.id}`, {
        orgId: org.id,
        userId: owner.id,
        role: "owner",
        joinedAt: new Date(),
      });

      try {
        await orgService.updateMemberRole(org.id, admin.id, owner.id, "member");
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_CANNOT_CHANGE_OWNER");
      }
    });

    test("should throw error when trying to promote to owner", async () => {
      const admin = createTestUser();
      const member = createTestUser();
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(member.id, member);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      try {
        await orgService.updateMemberRole(org.id, admin.id, member.id, "owner");
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_CANNOT_PROMOTE_OWNER");
      }
    });
  });

  describe("removeMember", () => {
    test("should remove member as admin", async () => {
      const admin = createTestUser();
      const member = createTestUser();
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(member.id, member);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      await orgService.removeMember(org.id, admin.id, member.id);

      expect(getMockStore().orgMembers.has(`${org.id}:${member.id}`)).toBe(false);
    });

    test("should allow member to remove themselves", async () => {
      const member = createTestUser();
      getMockStore().users.set(member.id, member);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      await orgService.removeMember(org.id, member.id, member.id);

      expect(getMockStore().orgMembers.has(`${org.id}:${member.id}`)).toBe(false);
    });

    test("should throw error when trying to remove owner", async () => {
      const admin = createTestUser();
      const owner = createTestUser();
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(owner.id, owner);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${owner.id}`, {
        orgId: org.id,
        userId: owner.id,
        role: "owner",
        joinedAt: new Date(),
      });

      try {
        await orgService.removeMember(org.id, admin.id, owner.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_CANNOT_REMOVE_OWNER");
      }
    });
  });

  describe("transferOwnership", () => {
    test("should transfer ownership successfully", async () => {
      const owner = createTestUser();
      const newOwner = createTestUser();
      getMockStore().users.set(owner.id, owner);
      getMockStore().users.set(newOwner.id, newOwner);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${owner.id}`, {
        orgId: org.id,
        userId: owner.id,
        role: "owner",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${newOwner.id}`, {
        orgId: org.id,
        userId: newOwner.id,
        role: "admin",
        joinedAt: new Date(),
      });

      await orgService.transferOwnership(org.id, owner.id, newOwner.id);

      const oldOwnerMember = getMockStore().orgMembers.get(`${org.id}:${owner.id}`);
      const newOwnerMember = getMockStore().orgMembers.get(`${org.id}:${newOwner.id}`);

      expect(oldOwnerMember?.role).toBe("admin");
      expect(newOwnerMember?.role).toBe("owner");
    });

    test("should throw error for non-owner", async () => {
      const admin = createTestUser();
      const member = createTestUser();
      getMockStore().users.set(admin.id, admin);
      getMockStore().users.set(member.id, member);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${admin.id}`, {
        orgId: org.id,
        userId: admin.id,
        role: "admin",
        joinedAt: new Date(),
      });
      getMockStore().orgMembers.set(`${org.id}:${member.id}`, {
        orgId: org.id,
        userId: member.id,
        role: "member",
        joinedAt: new Date(),
      });

      try {
        await orgService.transferOwnership(org.id, admin.id, member.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_ACCESS_DENIED");
      }
    });

    test("should throw error for non-member target", async () => {
      const owner = createTestUser();
      const nonMember = createTestUser();
      getMockStore().users.set(owner.id, owner);
      getMockStore().users.set(nonMember.id, nonMember);

      const org = createTestOrg();
      getMockStore().organizations.set(org.id, org);
      getMockStore().orgMembers.set(`${org.id}:${owner.id}`, {
        orgId: org.id,
        userId: owner.id,
        role: "owner",
        joinedAt: new Date(),
      });
      // nonMember is not a member

      try {
        await orgService.transferOwnership(org.id, owner.id, nonMember.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("ORG_MEMBER_NOT_FOUND");
      }
    });
  });
});
