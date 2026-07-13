/**
 * Unit tests for layout.service.ts
 */

import { describe, test, expect, beforeEach, mock } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import {
  createMockLayoutRepository,
  resetMockStore,
  getMockStore,
} from "../../mocks";
import {
  createTestLayout,
  createTestUser,
} from "../../mocks/factories";
import { generateId } from "../../../src/utils";

// Type for the layout service module
type LayoutServiceModule = typeof import("../../../src/services/layout.service");

// Mock layout repository to match actual repository interface
function createLayoutRepositoryMock() {
  const mockStore = getMockStore();

  return {
    async findById(id: string) {
      return mockStore.layouts.get(id) ?? null;
    },

    async findByIdWithAccess(id: string, userId: string) {
      const layout = mockStore.layouts.get(id);
      if (!layout || layout.userId !== userId) {
        return null;
      }
      return layout;
    },

    async findPersonalLayouts(userId: string) {
      return Array.from(mockStore.layouts.values()).filter(
        (l) => l.userId === userId && (l.orgId ?? null) === null
      );
    },

    async findByOrgId(orgId: string, userId: string) {
      const isMember = Array.from(mockStore.orgMembers.values()).some(
        (member) => member.orgId === orgId && member.userId === userId
      );
      return isMember
        ? Array.from(mockStore.layouts.values()).filter((layout) => layout.orgId === orgId)
        : [];
    },

    async create(data: {
      id: string;
      userId: string;
      name: string;
      permission?: string;
      data: unknown;
      savedAt: Date;
    }) {
      const layout = {
        id: data.id,
        userId: data.userId,
        name: data.name,
        permission: data.permission ?? "CREATOR_WRITE",
        data: data.data,
        savedAt: data.savedAt,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockStore.layouts.set(layout.id, layout as Parameters<typeof mockStore.layouts.set>[1]);
      return layout;
    },

    async update(id: string, userId: string, data: Partial<{ name: string; permission: string; data: unknown; savedAt: Date }>) {
      const layout = mockStore.layouts.get(id);
      if (!layout || layout.userId !== userId) {
        return null;
      }
      const updated = { ...layout, ...data, updatedAt: new Date() };
      mockStore.layouts.set(id, updated);
      return updated;
    },

    async updateWithPermission(id: string, userId: string, data: Partial<{ name: string; permission: string; data: unknown; savedAt: Date }>) {
      return this.update(id, userId, data);
    },

    async delete(id: string, userId: string) {
      const layout = mockStore.layouts.get(id);
      if (!layout || layout.userId !== userId) {
        return false;
      }
      return mockStore.layouts.delete(id);
    },

    async deleteWithPermission(id: string, userId: string) {
      return this.delete(id, userId);
    },

    async deleteAllByUserId(userId: string) {
      let count = 0;
      for (const [id, layout] of mockStore.layouts.entries()) {
        if (layout.userId === userId) {
          mockStore.layouts.delete(id);
          count++;
        }
      }
      return count;
    },
  };
}

describe("LayoutService", () => {
  let layoutService: LayoutServiceModule["layoutService"];
  let mockLayoutRepository: ReturnType<typeof createLayoutRepositoryMock>;

  beforeEach(async () => {
    // Reset mock store before each test
    resetMockStore();
    mockLayoutRepository = createLayoutRepositoryMock();

    // Mock the repository
    mock.module("../../../src/repositories", () => ({
      layoutRepository: mockLayoutRepository,
    }));

    // Re-import layout service to use mocked repository
    const module = await import("../../../src/services/layout.service");
    layoutService = module.layoutService;
  });

  describe("getLayouts", () => {
    test("should return empty array when no layouts exist", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const result = await layoutService.getLayouts(user.id);

      expect(result).toEqual([]);
    });

    test("should return all layouts for user", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const layout1 = createTestLayout({
        userId: user.id,
        name: "Layout 1",
      });
      const layout2 = createTestLayout({
        userId: user.id,
        name: "Layout 2",
      });
      getMockStore().layouts.set(layout1.id, layout1);
      getMockStore().layouts.set(layout2.id, layout2);

      const result = await layoutService.getLayouts(user.id);

      expect(result.length).toBe(2);
      expect(result.map((l) => l.name)).toContain("Layout 1");
      expect(result.map((l) => l.name)).toContain("Layout 2");
    });

    test("should not return layouts from other users", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const layout1 = createTestLayout({
        userId: user1.id,
        name: "User1 Layout",
      });
      const layout2 = createTestLayout({
        userId: user2.id,
        name: "User2 Layout",
      });
      getMockStore().layouts.set(layout1.id, layout1);
      getMockStore().layouts.set(layout2.id, layout2);

      const result = await layoutService.getLayouts(user1.id);

      expect(result.length).toBe(1);
      expect(result[0]!.name).toBe("User1 Layout");
    });
  });

  describe("getLayout", () => {
    test("should return layout for valid id", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const layout = createTestLayout({
        userId: user.id,
        name: "Test Layout",
        permission: "CREATOR_WRITE",
        data: { panels: [{ id: "panel1", type: "map" }] },
      });
      getMockStore().layouts.set(layout.id, layout);

      const result = await layoutService.getLayout(layout.id, user.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(layout.id);
      expect(result.name).toBe("Test Layout");
      expect(result.permission).toBe("CREATOR_WRITE");
    });

    test("should throw error for non-existent layout", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await layoutService.getLayout("nonexistent-id", user.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("LAYOUT_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should throw error for layout belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const layout = createTestLayout({ userId: user1.id });
      getMockStore().layouts.set(layout.id, layout);

      try {
        await layoutService.getLayout(layout.id, user2.id);
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("LAYOUT_NOT_FOUND");
      }
    });
  });

  describe("createLayout", () => {
    test("should create layout successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const input = {
        name: "New Layout",
        permission: "CREATOR_WRITE" as const,
        data: { panels: [] },
        savedAt: new Date().toISOString(),
      };

      const result = await layoutService.createLayout(user.id, input);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe("New Layout");
      expect(result.permission).toBe("CREATOR_WRITE");
    });

    test("should create layout with provided id", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const customId = generateId();
      const input = {
        id: customId,
        name: "Layout with Custom ID",
        permission: "CREATOR_WRITE" as const,
        data: { panels: [] },
        savedAt: new Date().toISOString(),
      };

      const result = await layoutService.createLayout(user.id, input);

      expect(result.id).toBe(customId);
    });

    test("should generate new id if provided id already exists", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      // Create existing layout with known ID
      const existingId = generateId();
      const existingLayout = createTestLayout({
        id: existingId,
        userId: user.id,
      });
      getMockStore().layouts.set(existingId, existingLayout);

      const input = {
        id: existingId, // Try to use same ID
        name: "New Layout",
        permission: "CREATOR_WRITE" as const,
        data: { panels: [] },
        savedAt: new Date().toISOString(),
      };

      const result = await layoutService.createLayout(user.id, input);

      // Should create with different ID
      expect(result.id).not.toBe(existingId);
      expect(result.name).toBe("New Layout");
    });

    test("should create layout with different permissions", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const permissions = ["CREATOR_WRITE", "ORG_READ", "ORG_WRITE"] as const;

      for (const permission of permissions) {
        const input = {
          name: `${permission} Layout`,
          permission,
          data: { panels: [] },
          savedAt: new Date().toISOString(),
        };

        const result = await layoutService.createLayout(user.id, input);
        expect(result.permission).toBe(permission);
      }
    });

    test("should store complex layout data", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const complexData = {
        panels: [
          { id: "panel1", type: "map", position: { x: 0, y: 0, w: 6, h: 4 } },
          { id: "panel2", type: "plot", position: { x: 6, y: 0, w: 6, h: 4 }, config: { topics: ["/odom"] } },
        ],
        settings: {
          theme: "dark",
          gridSize: 12,
        },
      };

      const input = {
        name: "Complex Layout",
        permission: "CREATOR_WRITE" as const,
        data: complexData,
        savedAt: new Date().toISOString(),
      };

      const result = await layoutService.createLayout(user.id, input);

      expect(result.data).toEqual(complexData);
    });
  });

  describe("updateLayout", () => {
    test("should update layout successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const savedAt = new Date();
      const layout = createTestLayout({
        userId: user.id,
        name: "Original Name",
        savedAt: savedAt,
      });
      getMockStore().layouts.set(layout.id, layout);

      const newSavedAt = new Date(savedAt.getTime() + 1000);
      const input = {
        name: "Updated Name",
        savedAt: newSavedAt.toISOString(),
      };

      const result = await layoutService.updateLayout(layout.id, user.id, input);

      expect(result.status).toBe("success");
      if (result.status === "success") {
        expect(result.layout.name).toBe("Updated Name");
      }
    });

    test("should return conflict when savedAt is older", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const serverSavedAt = new Date();
      const layout = createTestLayout({
        userId: user.id,
        savedAt: serverSavedAt,
      });
      getMockStore().layouts.set(layout.id, layout);

      // Client has older savedAt
      const clientSavedAt = new Date(serverSavedAt.getTime() - 1000);
      const input = {
        name: "Attempted Update",
        savedAt: clientSavedAt.toISOString(),
      };

      const result = await layoutService.updateLayout(layout.id, user.id, input);

      expect(result.status).toBe("conflict");
    });

    test("should throw error for non-existent layout", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      try {
        await layoutService.updateLayout("nonexistent-id", user.id, {
          savedAt: new Date().toISOString(),
        });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("LAYOUT_NOT_FOUND");
      }
    });

    test("should throw error for layout belonging to other user", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const layout = createTestLayout({ userId: user1.id });
      getMockStore().layouts.set(layout.id, layout);

      try {
        await layoutService.updateLayout(layout.id, user2.id, {
          savedAt: new Date().toISOString(),
        });
        expect(true).toBe(false);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("LAYOUT_NOT_FOUND");
      }
    });

    test("should update permission", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const savedAt = new Date();
      const layout = createTestLayout({
        userId: user.id,
        permission: "CREATOR_WRITE",
        savedAt: savedAt,
      });
      getMockStore().layouts.set(layout.id, layout);

      const newSavedAt = new Date(savedAt.getTime() + 1000);
      const result = await layoutService.updateLayout(layout.id, user.id, {
        permission: "ORG_READ",
        savedAt: newSavedAt.toISOString(),
      });

      expect(result.status).toBe("success");
      if (result.status === "success") {
        expect(result.layout.permission).toBe("ORG_READ");
      }
    });

    test("should update data", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const savedAt = new Date();
      const layout = createTestLayout({
        userId: user.id,
        data: { panels: [] },
        savedAt: savedAt,
      });
      getMockStore().layouts.set(layout.id, layout);

      const newData = { panels: [{ id: "new-panel", type: "image" }] };
      const newSavedAt = new Date(savedAt.getTime() + 1000);
      const result = await layoutService.updateLayout(layout.id, user.id, {
        data: newData,
        savedAt: newSavedAt.toISOString(),
      });

      expect(result.status).toBe("success");
      if (result.status === "success") {
        expect(result.layout.data).toEqual(newData);
      }
    });
  });

  describe("deleteLayout", () => {
    test("should delete layout successfully", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      const layout = createTestLayout({ userId: user.id });
      getMockStore().layouts.set(layout.id, layout);

      const result = await layoutService.deleteLayout(layout.id, user.id);

      expect(result).toBe(true);
      expect(getMockStore().layouts.has(layout.id)).toBe(false);
    });

    test("should report a missing layout", async () => {
      const user = createTestUser();
      getMockStore().users.set(user.id, user);

      await expect(layoutService.deleteLayout("nonexistent-id", user.id))
        .rejects.toMatchObject({ code: "LAYOUT_NOT_FOUND" });
    });

    test("should report a layout belonging to another user as inaccessible", async () => {
      const user1 = createTestUser();
      const user2 = createTestUser();
      getMockStore().users.set(user1.id, user1);
      getMockStore().users.set(user2.id, user2);

      const layout = createTestLayout({ userId: user1.id });
      getMockStore().layouts.set(layout.id, layout);

      await expect(layoutService.deleteLayout(layout.id, user2.id))
        .rejects.toMatchObject({ code: "LAYOUT_NOT_FOUND" });
      expect(getMockStore().layouts.has(layout.id)).toBe(true); // Layout should still exist
    });
  });
});
