import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { orgService, apiKeyService, extensionService } from "../services";
import { auth } from "../middleware";
import {
  createOrgSchema,
  updateOrgSchema,
  addMemberSchema,
  updateMemberRoleSchema,
} from "../types";
import { z } from "zod";

const orgRoutes = new Hono();

// All organization routes require authentication
orgRoutes.use("/*", auth());

/**
 * GET /api/orgs
 * Get all organizations the current user belongs to
 */
orgRoutes.get("/", async (c) => {
  const user = c.get("user");
  const orgs = await orgService.getOrgs(user.sub);
  return c.json({ data: orgs });
});

/**
 * POST /api/orgs
 * Create a new organization
 */
orgRoutes.post("/", zValidator("json", createOrgSchema), async (c) => {
  const user = c.get("user");
  const input = c.req.valid("json");
  const org = await orgService.createOrg(user.sub, input);
  return c.json({ data: org }, 201);
});

/**
 * GET /api/orgs/:id
 * Get organization details
 */
orgRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const org = await orgService.getOrg(orgId, user.sub);
  return c.json({ data: org });
});

/**
 * GET /api/orgs/:id/storage
 * Get storage statistics for organization
 */
orgRoutes.get("/:id/storage", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const stats = await orgService.getStorageStats(orgId, user.sub);
  return c.json({ data: stats });
});

/**
 * GET /api/orgs/:id/can-delete
 * Check if organization can be deleted (owner only)
 * Returns counts of resources that would block deletion
 */
orgRoutes.get("/:id/can-delete", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const result = await orgService.checkCanDelete(orgId, user.sub);
  return c.json({ data: result });
});

/**
 * PATCH /api/orgs/:id
 * Update organization (admin only)
 */
orgRoutes.patch("/:id", zValidator("json", updateOrgSchema), async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const input = c.req.valid("json");
  const org = await orgService.updateOrg(orgId, user.sub, input);
  return c.json({ data: org });
});

/**
 * DELETE /api/orgs/:id
 * Delete organization (owner only)
 */
orgRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  await orgService.deleteOrg(orgId, user.sub);
  return c.json({ success: true });
});

/**
 * GET /api/orgs/:id/members
 * Get organization members
 */
orgRoutes.get("/:id/members", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const members = await orgService.getMembers(orgId, user.sub);
  return c.json({ data: members });
});

/**
 * POST /api/orgs/:id/members
 * Add member to organization (admin only)
 */
orgRoutes.post(
  "/:id/members",
  zValidator("json", addMemberSchema),
  async (c) => {
    const user = c.get("user");
    const orgId = c.req.param("id");
    const input = c.req.valid("json");
    const member = await orgService.addMember(orgId, user.sub, input);
    return c.json({ data: member }, 201);
  },
);

/**
 * PATCH /api/orgs/:id/members/:userId
 * Update member role (admin only)
 */
orgRoutes.patch(
  "/:id/members/:userId",
  zValidator("json", updateMemberRoleSchema),
  async (c) => {
    const user = c.get("user");
    const orgId = c.req.param("id");
    const targetUserId = c.req.param("userId");
    const { role } = c.req.valid("json");
    const member = await orgService.updateMemberRole(
      orgId,
      user.sub,
      targetUserId,
      role,
    );
    return c.json({ data: member });
  },
);

/**
 * DELETE /api/orgs/:id/members/:userId
 * Remove member from organization (admin only, or self)
 */
orgRoutes.delete("/:id/members/:userId", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const targetUserId = c.req.param("userId");
  await orgService.removeMember(orgId, user.sub, targetUserId);
  return c.json({ success: true });
});

// ===== API Keys Routes =====

const createApiKeySchema = z.object({
  name: z.string().min(1).max(255),
});

/**
 * GET /api/orgs/:id/api-keys
 * Get all API keys for an organization
 */
orgRoutes.get("/:id/api-keys", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const keys = await apiKeyService.getApiKeys(orgId, user.sub);
  return c.json({ data: keys });
});

/**
 * POST /api/orgs/:id/api-keys
 * Create a new API key
 */
orgRoutes.post("/:id/api-keys", zValidator("json", createApiKeySchema), async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const { name } = c.req.valid("json");
  const result = await apiKeyService.createApiKey(orgId, user.sub, name);
  return c.json({ data: result }, 201);
});

/**
 * DELETE /api/orgs/:id/api-keys/:keyId
 * Delete an API key
 */
orgRoutes.delete("/:id/api-keys/:keyId", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const keyId = c.req.param("keyId");
  await apiKeyService.deleteApiKey(orgId, user.sub, keyId);
  return c.json({ success: true });
});

// ===== Extensions Routes =====

const uploadExtensionSchema = z.object({
  name: z.string().min(1).max(100),
  displayName: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  version: z.string().min(1).max(50),
  storagePath: z.string().min(1), // In production, this would be handled by file upload
});

const reviewExtensionSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  reviewNote: z.string().max(1000).optional(),
});

const updateExtensionSettingSchema = z.object({
  isDefault: z.boolean().optional(),
  isEnabled: z.boolean().optional(),
});

/**
 * GET /api/orgs/:id/extensions
 * Get all extensions for an organization
 */
orgRoutes.get("/:id/extensions", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const status = c.req.query("status") as "pending" | "approved" | "rejected" | undefined;
  const extensions = await extensionService.getExtensions(orgId, user.sub, status);
  return c.json({ data: extensions });
});

/**
 * GET /api/orgs/:id/extensions/:extensionId
 * Get a single extension
 */
orgRoutes.get("/:id/extensions/:extensionId", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const extensionId = c.req.param("extensionId");
  const extension = await extensionService.getExtension(orgId, user.sub, extensionId);
  return c.json({ data: extension });
});

/**
 * POST /api/orgs/:id/extensions
 * Upload a new extension
 */
orgRoutes.post("/:id/extensions", zValidator("json", uploadExtensionSchema), async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const data = c.req.valid("json");
  const extension = await extensionService.uploadExtension(orgId, user.sub, data);
  return c.json({ data: extension }, 201);
});

/**
 * POST /api/orgs/:id/extensions/:extensionId/review
 * Review an extension (admin only)
 */
orgRoutes.post(
  "/:id/extensions/:extensionId/review",
  zValidator("json", reviewExtensionSchema),
  async (c) => {
    const user = c.get("user");
    const orgId = c.req.param("id");
    const extensionId = c.req.param("extensionId");
    const decision = c.req.valid("json");
    const extension = await extensionService.reviewExtension(
      orgId,
      user.sub,
      extensionId,
      decision,
    );
    return c.json({ data: extension });
  },
);

/**
 * DELETE /api/orgs/:id/extensions/:extensionId
 * Delete an extension
 */
orgRoutes.delete("/:id/extensions/:extensionId", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const extensionId = c.req.param("extensionId");
  await extensionService.deleteExtension(orgId, user.sub, extensionId);
  return c.json({ success: true });
});

/**
 * GET /api/orgs/:id/extension-settings
 * Get extension settings for an organization
 */
orgRoutes.get("/:id/extension-settings", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("id");
  const settings = await extensionService.getExtensionSettings(orgId, user.sub);
  return c.json({ data: settings });
});

/**
 * PUT /api/orgs/:id/extension-settings/:extensionId
 * Update extension setting (admin only)
 */
orgRoutes.put(
  "/:id/extension-settings/:extensionId",
  zValidator("json", updateExtensionSettingSchema),
  async (c) => {
    const user = c.get("user");
    const orgId = c.req.param("id");
    const extensionId = c.req.param("extensionId");
    const data = c.req.valid("json");
    const setting = await extensionService.updateExtensionSetting(
      orgId,
      user.sub,
      extensionId,
      data,
    );
    return c.json({ data: setting });
  },
);

export { orgRoutes };
