import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";

import { apiKeyService } from "../services";
import { auth } from "../middleware";

const apiKeyRoutes = new Hono();

// All API key routes require authentication
apiKeyRoutes.use("/*", auth());

const createApiKeySchema = z.object({
  name: z.string().min(1).max(255),
});

/**
 * GET /api/orgs/:orgId/api-keys
 * Get all API keys for an organization
 */
apiKeyRoutes.get("/", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("orgId");
  if (!orgId) {
    return c.json({ error: { code: "INVALID_REQUEST", message: "Organization ID is required" } }, 400);
  }
  const keys = await apiKeyService.getApiKeys(orgId, user.sub);
  return c.json({ data: keys });
});

/**
 * POST /api/orgs/:orgId/api-keys
 * Create a new API key
 */
apiKeyRoutes.post("/", zValidator("json", createApiKeySchema), async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("orgId");
  if (!orgId) {
    return c.json({ error: { code: "INVALID_REQUEST", message: "Organization ID is required" } }, 400);
  }
  const { name } = c.req.valid("json");
  const result = await apiKeyService.createApiKey(orgId, user.sub, name);
  return c.json({ data: result }, 201);
});

/**
 * DELETE /api/orgs/:orgId/api-keys/:keyId
 * Delete an API key
 */
apiKeyRoutes.delete("/:keyId", async (c) => {
  const user = c.get("user");
  const orgId = c.req.param("orgId");
  if (!orgId) {
    return c.json({ error: { code: "INVALID_REQUEST", message: "Organization ID is required" } }, 400);
  }
  const keyId = c.req.param("keyId");
  await apiKeyService.deleteApiKey(orgId, user.sub, keyId);
  return c.json({ success: true });
});

export { apiKeyRoutes };
