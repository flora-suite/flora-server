import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { authService } from "../services";
import { auth } from "../middleware";
import { registerSchema, loginSchema, refreshSchema } from "../types";

const authRoutes = new Hono();

/**
 * POST /api/auth/register
 * Register a new user
 */
authRoutes.post(
  "/register",
  zValidator("json", registerSchema),
  async (c) => {
    const input = c.req.valid("json");
    const result = await authService.register(input);
    return c.json(result, 201);
  }
);

/**
 * POST /api/auth/login
 * Login user
 */
authRoutes.post(
  "/login",
  zValidator("json", loginSchema),
  async (c) => {
    const input = c.req.valid("json");
    const result = await authService.login(input);
    return c.json(result);
  }
);

/**
 * POST /api/auth/refresh
 * Refresh access token
 */
authRoutes.post(
  "/refresh",
  zValidator("json", refreshSchema),
  async (c) => {
    const { refreshToken } = c.req.valid("json");
    const result = await authService.refresh(refreshToken);
    return c.json(result);
  }
);

/**
 * POST /api/auth/logout
 * Logout user (invalidate refresh token)
 */
authRoutes.post(
  "/logout",
  zValidator("json", refreshSchema),
  async (c) => {
    const { refreshToken } = c.req.valid("json");
    await authService.logout(refreshToken);
    return c.json({ message: "Logged out successfully" });
  }
);

/**
 * GET /api/auth/me
 * Get current user info (protected)
 */
authRoutes.get("/me", auth(), async (c) => {
  const user = c.get("user");
  const result = await authService.getCurrentUser(user.sub);
  return c.json(result);
});

export { authRoutes };
