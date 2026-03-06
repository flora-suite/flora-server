import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { layoutService } from "../services";
import { auth } from "../middleware";
import { createLayoutSchema, updateLayoutSchema, layoutListQuerySchema } from "../types";

const layoutRoutes = new Hono();

// All layout routes require authentication
layoutRoutes.use("/*", auth());

/**
 * GET /api/layouts
 * Get layouts for the current user
 * Query params:
 *   - orgId: Organization ID (optional, if not provided returns personal layouts)
 */
layoutRoutes.get("/", zValidator("query", layoutListQuerySchema), async (c) => {
  const user = c.get("user");
  const { orgId } = c.req.valid("query");
  const layouts = await layoutService.getLayouts(user.sub, orgId);
  return c.json(layouts);
});

/**
 * GET /api/layouts/:id
 * Get a specific layout by ID
 */
layoutRoutes.get("/:id", async (c) => {
  const user = c.get("user");
  const layoutId = c.req.param("id");
  const layout = await layoutService.getLayout(layoutId, user.sub);
  return c.json(layout);
});

/**
 * POST /api/layouts
 * Create a new layout
 * Body:
 *   - orgId: Organization ID (optional, if not provided creates a personal layout)
 */
layoutRoutes.post(
  "/",
  zValidator("json", createLayoutSchema),
  async (c) => {
    const user = c.get("user");
    const input = c.req.valid("json");
    const layout = await layoutService.createLayout(user.sub, input);
    return c.json(layout, 201);
  }
);

/**
 * PUT /api/layouts/:id
 * Update a layout
 * Returns 409 Conflict if the layout was modified since the client's savedAt
 */
layoutRoutes.put(
  "/:id",
  zValidator("json", updateLayoutSchema),
  async (c) => {
    const user = c.get("user");
    const layoutId = c.req.param("id");
    const input = c.req.valid("json");

    const result = await layoutService.updateLayout(layoutId, user.sub, input);

    if (result.status === "conflict") {
      return c.json({ status: "conflict" }, 409);
    }

    return c.json({ status: "success", newLayout: result.layout });
  }
);

/**
 * DELETE /api/layouts/:id
 * Delete a layout (only creator can delete)
 */
layoutRoutes.delete("/:id", async (c) => {
  const user = c.get("user");
  const layoutId = c.req.param("id");
  const deleted = await layoutService.deleteLayout(layoutId, user.sub);
  return c.json({ deleted });
});

export { layoutRoutes };
