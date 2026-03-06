import { layoutRepository } from "../repositories";
import { AppError } from "../middleware";
import { generateId } from "../utils";
import type { Layout, LayoutPermission } from "../db/schema";

// ===== Types =====

export interface LayoutResponse {
  id: string;
  name: string;
  permission: LayoutPermission;
  data: unknown;
  savedAt: string;
  orgId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLayoutInput {
  id?: string;
  name: string;
  permission: LayoutPermission;
  data?: unknown;
  savedAt: string;
  orgId?: string;
}

export interface UpdateLayoutInput {
  name?: string;
  permission?: LayoutPermission;
  data?: unknown;
  savedAt: string;
}

// ===== Helper Functions =====

function toLayoutResponse(layout: Layout): LayoutResponse {
  return {
    id: layout.id,
    name: layout.name,
    permission: layout.permission,
    data: layout.data,
    savedAt: layout.savedAt.toISOString(),
    orgId: layout.orgId,
    createdAt: layout.createdAt.toISOString(),
    updatedAt: layout.updatedAt.toISOString(),
  };
}

// ===== Service =====

export const layoutService = {
  /**
   * Get layouts based on context (personal or organization)
   * @param userId - The user ID
   * @param orgId - Organization ID (undefined for personal layouts)
   */
  async getLayouts(userId: string, orgId?: string): Promise<LayoutResponse[]> {
    let layouts: Layout[];

    if (orgId) {
      // Get organization layouts
      layouts = await layoutRepository.findByOrgId(orgId, userId);
    } else {
      // Get personal layouts (no org association)
      layouts = await layoutRepository.findPersonalLayouts(userId);
    }

    return layouts.map(toLayoutResponse);
  },

  /**
   * Get a specific layout by ID
   * Uses access check to ensure user can view the layout
   */
  async getLayout(layoutId: string, userId: string): Promise<LayoutResponse> {
    const layout = await layoutRepository.findByIdWithAccess(layoutId, userId);
    if (!layout) {
      throw new AppError("LAYOUT_NOT_FOUND", "Layout not found", 404);
    }
    return toLayoutResponse(layout);
  },

  /**
   * Create a new layout
   * @param userId - The user creating the layout
   * @param input - Layout creation input
   */
  async createLayout(
    userId: string,
    input: CreateLayoutInput
  ): Promise<LayoutResponse> {
    let layoutId = input.id ?? generateId();

    // If an ID was provided, check if it already exists
    if (input.id) {
      const existing = await layoutRepository.findById(input.id);
      if (existing) {
        // If ID already exists, generate a new one instead of throwing an error
        // This provides better UX as the client doesn't need to handle conflicts
        layoutId = generateId();
      }
    }

    const layout = await layoutRepository.create({
      id: layoutId,
      userId,
      orgId: input.orgId ?? null,
      name: input.name,
      permission: input.permission,
      data: input.data,
      savedAt: new Date(input.savedAt),
    });
    return toLayoutResponse(layout);
  },

  /**
   * Update an existing layout
   * Uses permission check - creator can always update, org members can update if permission is ORG_WRITE
   */
  async updateLayout(
    layoutId: string,
    userId: string,
    input: UpdateLayoutInput
  ): Promise<{ status: "success"; layout: LayoutResponse } | { status: "conflict" }> {
    // First check if user has access to the layout
    const existing = await layoutRepository.findByIdWithAccess(layoutId, userId);
    if (!existing) {
      throw new AppError("LAYOUT_NOT_FOUND", "Layout not found", 404);
    }

    // Check for conflicts - if the layout was updated after the client's savedAt
    const clientSavedAt = new Date(input.savedAt);
    if (existing.savedAt > clientSavedAt) {
      return { status: "conflict" };
    }

    const updateData: Partial<Layout> = {
      savedAt: clientSavedAt,
    };

    if (input.name !== undefined) {
      updateData.name = input.name;
    }
    if (input.permission !== undefined) {
      updateData.permission = input.permission;
    }
    if (input.data !== undefined) {
      updateData.data = input.data;
    }

    const updated = await layoutRepository.updateWithPermission(layoutId, userId, updateData);
    if (!updated) {
      throw new AppError("LAYOUT_UPDATE_FAILED", "Failed to update layout - permission denied", 403);
    }

    return { status: "success", layout: toLayoutResponse(updated) };
  },

  /**
   * Delete a layout
   * Only the creator can delete
   */
  async deleteLayout(layoutId: string, userId: string): Promise<boolean> {
    // First check if layout exists and user has access
    const existing = await layoutRepository.findByIdWithAccess(layoutId, userId);
    if (!existing) {
      throw new AppError("LAYOUT_NOT_FOUND", "Layout not found", 404);
    }

    // Only creator can delete
    if (existing.userId !== userId) {
      throw new AppError("LAYOUT_DELETE_DENIED", "Only the layout creator can delete it", 403);
    }

    const deleted = await layoutRepository.deleteWithPermission(layoutId, userId);
    return deleted;
  },
};
