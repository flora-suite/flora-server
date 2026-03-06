import { apiKeyRepository, orgRepository } from "../repositories";
import { AppError } from "../middleware";
import { generateId } from "../utils";
import { hashApiKey, generateApiKey } from "../utils/hash";
import type { ApiKey } from "../db/schema";

export type ApiKeyResponse = {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | undefined;
};

export type CreateApiKeyResponse = {
  apiKey: ApiKeyResponse;
  rawKey: string; // The actual key, only returned once
};

function toApiKeyResponse(key: ApiKey): ApiKeyResponse {
  return {
    id: key.id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    createdAt: key.createdAt.toISOString(),
    lastUsedAt: key.lastUsedAt?.toISOString(),
  };
}

export const apiKeyService = {
  /**
   * Get all API keys for an organization
   */
  async getApiKeys(orgId: string, userId: string): Promise<ApiKeyResponse[]> {
    // Check membership (any member can view)
    const isMember = await orgRepository.isMember(orgId, userId);
    if (!isMember) {
      throw new AppError("ORG_ACCESS_DENIED", "You are not a member of this organization", 403);
    }

    const keys = await apiKeyRepository.findByOrgId(orgId);
    return keys.map(toApiKeyResponse);
  },

  /**
   * Create a new API key (admin only)
   */
  async createApiKey(
    orgId: string,
    userId: string,
    name: string,
  ): Promise<CreateApiKeyResponse> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, userId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    // Generate the raw API key
    const rawKey = generateApiKey();
    const keyHash = hashApiKey(rawKey);
    const keyPrefix = rawKey.slice(0, 12) + "...";

    // Create the API key record
    const apiKey = await apiKeyRepository.create({
      id: generateId(),
      orgId,
      createdByUserId: userId,
      name,
      keyHash,
      keyPrefix,
    });

    return {
      apiKey: toApiKeyResponse(apiKey),
      rawKey, // Only returned once
    };
  },

  /**
   * Delete an API key (admin only)
   */
  async deleteApiKey(orgId: string, userId: string, keyId: string): Promise<void> {
    // Check admin access
    const isAdmin = await orgRepository.isAdmin(orgId, userId);
    if (!isAdmin) {
      throw new AppError("ORG_ACCESS_DENIED", "Admin access required", 403);
    }

    const deleted = await apiKeyRepository.delete(keyId, orgId);
    if (!deleted) {
      throw new AppError("API_KEY_NOT_FOUND", "API key not found", 404);
    }
  },

  /**
   * Validate an API key and return the organization ID
   * Used for API authentication
   */
  async validateApiKey(rawKey: string): Promise<{ orgId: string; keyId: string } | undefined> {
    const keyHash = hashApiKey(rawKey);
    const apiKey = await apiKeyRepository.findByKeyHash(keyHash);

    if (!apiKey) {
      return undefined;
    }

    // Check if key has expired
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return undefined;
    }

    // Update last used timestamp
    await apiKeyRepository.updateLastUsed(apiKey.id);

    return {
      orgId: apiKey.orgId,
      keyId: apiKey.id,
    };
  },
};
