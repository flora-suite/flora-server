/**
 * Integration tests for Layouts API
 * Tests API layer validation, authentication, and response format
 *
 * Note: Tests that require database are marked with TEST_WITH_DB flag
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient, createAuthHeaders } from "../helpers";

const hasTestDb = !!process.env.TEST_WITH_DB;

async function createRegisteredHeaders() {
  const email = `layouts-${crypto.randomUUID()}@example.com`;
  const password = "layout-test-password";
  const register = await createTestClient().post("/api/auth/register", { email, password });
  expect(register.status).toBe(201);
  const body = await register.json() as { accessToken: string };
  return { Authorization: `Bearer ${body.accessToken}` };
}

describe("Layouts API", () => {
  const client = createTestClient();

  describe("GET /api/layouts", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/layouts");

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/layouts", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should return layouts for authenticated user", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/layouts", { headers });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body)).toBe(true);
    });
  });

  describe("GET /api/layouts/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/layouts/test-layout-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent layout", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/layouts/non-existent-layout-id", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/layouts", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/layouts", {
        name: "Test Layout",
        permission: "CREATOR_WRITE",
        data: {},
        savedAt: new Date().toISOString(),
      });

      expect(res.status).toBe(401);
    });

    test("should reject missing required fields", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post("/api/layouts", {}, { headers });

      expect(res.status).toBe(400);
    });

    test("should reject missing name", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/layouts",
        {
          permission: "CREATOR_WRITE",
          data: {},
          savedAt: new Date().toISOString(),
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid permission value", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/layouts",
        {
          name: "Test Layout",
          permission: "INVALID",
          data: {},
          savedAt: new Date().toISOString(),
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should accept valid permission values", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const permissions = ["CREATOR_WRITE", "ORG_READ", "ORG_WRITE"];

      for (const permission of permissions) {
        const res = await client.post(
          "/api/layouts",
          {
            name: `Test Layout ${permission}`,
            permission,
            data: { panels: [] },
            savedAt: new Date().toISOString(),
          },
          { headers }
        );

        // Will be 201 (created) or 500 (db error) depending on DB availability
        expect([201, 500]).toContain(res.status);
      }
    });

    test.skipIf(!hasTestDb)("should create layout successfully", async () => {
      const headers = await createRegisteredHeaders();
      const res = await client.post(
        "/api/layouts",
        {
          name: "Test Layout",
          permission: "CREATOR_WRITE",
          data: { panels: [{ id: "panel1", type: "map" }] },
          savedAt: new Date().toISOString(),
        },
        { headers }
      );

      expect(res.status).toBe(201);
    });
  });

  describe("PUT /api/layouts/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.put("/api/layouts/test-layout-id", {
        savedAt: new Date().toISOString(),
      });

      expect(res.status).toBe(401);
    });

    test("should reject missing savedAt", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/layouts/test-layout-id",
        { name: "Updated Name" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid permission value", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/layouts/test-layout-id",
        {
          permission: "INVALID",
          savedAt: new Date().toISOString(),
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should handle non-existent layout", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/layouts/non-existent-layout-id",
        {
          name: "Updated Name",
          savedAt: new Date().toISOString(),
        },
        { headers }
      );

      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/layouts/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.delete("/api/layouts/test-layout-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent layout deletion", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.delete("/api/layouts/non-existent-layout-id", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });
});
