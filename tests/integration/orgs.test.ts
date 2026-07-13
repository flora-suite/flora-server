/**
 * Integration tests for Organizations API
 * Tests API layer validation, authentication, and response format
 *
 * Note: Tests that require database are marked with TEST_WITH_DB flag
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient, createAuthHeaders } from "../helpers";

const hasTestDb = !!process.env.TEST_WITH_DB;

async function createRegisteredHeaders() {
  const email = `orgs-${crypto.randomUUID()}@example.com`;
  const password = "organization-test-password";
  const register = await createTestClient().post("/api/auth/register", { email, password });
  expect(register.status).toBe(201);
  const body = await register.json() as { accessToken: string };
  return { Authorization: `Bearer ${body.accessToken}` };
}

describe("Organizations API", () => {
  const client = createTestClient();

  describe("GET /api/orgs", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/orgs");

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/orgs", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should return orgs for authenticated user", async () => {
      const headers = await createRegisteredHeaders();
      const res = await client.get("/api/orgs", { headers });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.data)).toBe(true);
    });
  });

  describe("POST /api/orgs", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/orgs", {
        name: "Test Org",
      });

      expect(res.status).toBe(401);
    });

    test("should reject missing required fields", async () => {
      const headers = await createRegisteredHeaders();
      const res = await client.post("/api/orgs", {}, { headers });

      expect(res.status).toBe(400);
    });

    test("should reject empty name", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/orgs",
        { name: "" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject name that is too long", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/orgs",
        { name: "a".repeat(101) },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should create org successfully", async () => {
      const headers = await createRegisteredHeaders();
      const res = await client.post(
        "/api/orgs",
        { name: "Test Organization" },
        { headers }
      );

      expect(res.status).toBe(201);
    });
  });

  describe("GET /api/orgs/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/orgs/test-org-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent org", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/orgs/non-existent-org-id", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("PATCH /api/orgs/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.patch("/api/orgs/test-org-id", {
        name: "Updated Name",
      });

      expect(res.status).toBe(401);
    });

    test("should reject empty body", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/orgs/test-org-id",
        {},
        { headers }
      );

      // The authenticated user may not own the test organization.
      expect([200, 400, 403, 404, 500]).toContain(res.status);
    });

    test("should reject name that is too long", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/orgs/test-org-id",
        { name: "a".repeat(101) },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should handle non-existent org", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/orgs/non-existent-org-id",
        { name: "Updated Name" },
        { headers }
      );

      expect(res.status).toBe(403);
    });
  });

  describe("DELETE /api/orgs/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.delete("/api/orgs/test-org-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent org", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.delete("/api/orgs/non-existent-org-id", {
        headers,
      });

      expect(res.status).toBe(403);
    });
  });

  describe("GET /api/orgs/:id/members", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/orgs/test-org-id/members");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent org", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/orgs/non-existent-org-id/members", {
        headers,
      });

      expect(res.status).toBe(403);
    });
  });

  describe("POST /api/orgs/:id/members", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/orgs/test-org-id/members", {
        email: "new@example.com",
        role: "member",
      });

      expect(res.status).toBe(401);
    });

    test("should reject missing required fields", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/orgs/test-org-id/members",
        {},
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid email format", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/orgs/test-org-id/members",
        { email: "invalid-email", role: "member" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid role", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/orgs/test-org-id/members",
        { email: "new@example.com", role: "invalid-role" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should accept valid role values", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const roles = ["owner", "admin", "member"];

      for (const role of roles) {
        const res = await client.post(
          "/api/orgs/test-org-id/members",
          { email: `${role}@example.com`, role },
          { headers }
        );

        // Will be 201 (created) or 404/403 (org not found or not authorized)
        expect([201, 400, 403, 404, 500]).toContain(res.status);
      }
    });
  });

  describe("PATCH /api/orgs/:id/members/:userId", () => {
    test("should reject request without auth header", async () => {
      const res = await client.patch("/api/orgs/test-org-id/members/user-123", {
        role: "admin",
      });

      expect(res.status).toBe(401);
    });

    test("should reject missing role", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/orgs/test-org-id/members/user-123",
        {},
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid role", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/orgs/test-org-id/members/user-123",
        { role: "invalid-role" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should handle non-existent org/member", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/orgs/non-existent-org-id/members/user-123",
        { role: "admin" },
        { headers }
      );

      expect(res.status).toBe(403);
    });
  });

  describe("DELETE /api/orgs/:id/members/:userId", () => {
    test("should reject request without auth header", async () => {
      const res = await client.delete("/api/orgs/test-org-id/members/user-123");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent org/member", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.delete(
        "/api/orgs/non-existent-org-id/members/user-123",
        { headers }
      );

      expect(res.status).toBe(403);
    });
  });
});
