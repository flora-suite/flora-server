/**
 * E2E authentication lifecycle. Requires the isolated flora_test database.
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { app } from "../../src/app";

const hasTestDb = process.env.TEST_WITH_DB === "true";

describe("E2E authentication lifecycle", () => {
  test.skipIf(!hasTestDb)("registers, authenticates, refreshes, and logs out", async () => {
    const email = `e2e-${crypto.randomUUID()}@example.com`;
    const password = "correct-horse-battery-staple";

    const register = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, name: "E2E User" }),
    });
    expect(register.status).toBe(201);

    const login = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    expect(login.status).toBe(200);
    const loginBody = await login.json() as { accessToken: string; refreshToken: string };

    const me = await app.request("/api/auth/me", {
      headers: { Authorization: `Bearer ${loginBody.accessToken}` },
    });
    expect(me.status).toBe(200);

    const refresh = await app.request("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: loginBody.refreshToken }),
    });
    expect(refresh.status).toBe(200);
    const refreshBody = await refresh.json() as { refreshToken: string };

    const logout = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: refreshBody.refreshToken }),
    });
    expect(logout.status).toBe(200);

    const reuse = await app.request("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: refreshBody.refreshToken }),
    });
    expect(reuse.status).toBe(401);
  });
});
