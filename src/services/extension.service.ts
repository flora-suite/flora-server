import {
  extensionRepository,
  orgExtensionSettingRepository,
  orgRepository,
} from "../repositories";
import { AppError } from "../middleware";
import { generateId } from "../utils";
import type { Extension, ExtensionStatus } from "../db/schema";

export type ExtensionResponse = {
  id: string;
  orgId: string;
  name: string;
  displayName: string;
  description: string | undefined;
  version: string;
  status: ExtensionStatus;
  uploadedByUserId: string;
  reviewedByUserId: string | undefined;
  reviewedAt: string | undefined;
  reviewNote: string | undefined;
  createdAt: string;
  updatedAt: string;
};

export type ExtensionSettingResponse = {
  extensionId: string;
  isDefault: boolean;
  isEnabled: boolean;
};

function toExtensionResponse(ext: Extension): ExtensionResponse {
  return {
    id: ext.id,
    orgId: ext.orgId,
    name: ext.name,
    displayName: ext.displayName,
    description: ext.description ?? undefined,
    version: ext.version,
    status: ext.status as ExtensionStatus,
    uploadedByUserId: ext.uploadedByUserId,
    reviewedByUserId: ext.reviewedByUserId ?? undefined,
    reviewedAt: ext.reviewedAt?.toISOString(),
    reviewNote: ext.reviewNote ?? undefined,
    createdAt: ext.createdAt.toISOString(),
    updatedAt: ext.updatedAt.toISOString(),
  };
}

export const extensionService = {
  /**
   * Get all extensions for an organization
   */
  async getExtensions(
    orgId: string,
    userId: string,
    status?: ExtensionStatus,
  ): Promise<ExtensionResponse[]> {
    // Check membership (any member can view)
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    let extensions;
    if (status) {
      extensions = await extensionRepository.findByStatus(orgId, status);
    } else {
      extensions = await extensionRepository.findByOrgId(orgId);
    }

    return extensions.map(toExtensionResponse);
  },

  /**
   * Get a single extension by ID
   */
  async getExtension(orgId: string, userId: string, extensionId: string): Promise<ExtensionResponse> {
    // Check membership
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    const extension = await extensionRepository.findById(extensionId);
    if (!extension || extension.orgId !== orgId) {
      throw new AppError("EXTENSION_NOT_FOUND", "Extension not found", 404);
    }

    return toExtensionResponse(extension);
  },

  /**
   * Upload a new extension (any member can upload, but requires admin approval)
   */
  async uploadExtension(
    orgId: string,
    userId: string,
    data: {
      name: string;
      displayName: string;
      description?: string;
      version: string;
      storagePath: string;
    },
  ): Promise<ExtensionResponse> {
    // Check membership
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    // Create the extension record (status: pending)
    const extension = await extensionRepository.create({
      id: generateId(),
      orgId,
      uploadedByUserId: userId,
      name: data.name,
      displayName: data.displayName,
      description: data.description,
      version: data.version,
      storagePath: data.storagePath,
      status: "pending",
    });

    return toExtensionResponse(extension);
  },

  /**
   * Review an extension (admin only)
   */
  async reviewExtension(
    orgId: string,
    userId: string,
    extensionId: string,
    decision: {
      status: "approved" | "rejected";
      reviewNote?: string;
    },
  ): Promise<ExtensionResponse> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, userId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // Check extension exists and belongs to org
    const extension = await extensionRepository.findById(extensionId);
    if (!extension || extension.orgId !== orgId) {
      throw new AppError("EXTENSION_NOT_FOUND", "Extension not found", 404);
    }

    // Update the extension status
    const updated = await extensionRepository.updateStatus(
      extensionId,
      decision.status,
      userId,
      decision.reviewNote,
    );

    if (!updated) {
      throw new AppError("EXTENSION_UPDATE_FAILED", "Failed to update extension", 500);
    }

    return toExtensionResponse(updated);
  },

  /**
   * Delete an extension (admin only)
   */
  async deleteExtension(orgId: string, userId: string, extensionId: string): Promise<void> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, userId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    const deleted = await extensionRepository.delete(extensionId, orgId);
    if (!deleted) {
      throw new AppError("EXTENSION_NOT_FOUND", "Extension not found", 404);
    }
  },

  /**
   * Get extension settings for an organization
   */
  async getExtensionSettings(
    orgId: string,
    userId: string,
  ): Promise<ExtensionSettingResponse[]> {
    // Check membership
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    const settings = await orgExtensionSettingRepository.findByOrgId(orgId);
    return settings.map((s) => ({
      extensionId: s.extensionId,
      isDefault: s.isDefault,
      isEnabled: s.isEnabled,
    }));
  },

  /**
   * Update extension setting (admin only)
   */
  async updateExtensionSetting(
    orgId: string,
    userId: string,
    extensionId: string,
    data: {
      isDefault?: boolean;
      isEnabled?: boolean;
    },
  ): Promise<ExtensionSettingResponse> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, userId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // Check extension exists and is approved
    const extension = await extensionRepository.findById(extensionId);
    if (!extension || extension.orgId !== orgId) {
      throw new AppError("EXTENSION_NOT_FOUND", "Extension not found", 404);
    }

    if (extension.status !== "approved") {
      throw new AppError(
        "EXTENSION_NOT_APPROVED",
        "Only approved extensions can be configured",
        400,
      );
    }

    // Upsert the setting
    const setting = await orgExtensionSettingRepository.upsert({
      orgId,
      extensionId,
      isDefault: data.isDefault ?? false,
      isEnabled: data.isEnabled ?? true,
    });

    return {
      extensionId: setting.extensionId,
      isDefault: setting.isDefault,
      isEnabled: setting.isEnabled,
    };
  },
};
