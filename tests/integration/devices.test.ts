/**
 * Integration tests for Devices API
 * Tests API layer validation, authentication, and response format
 *
 * Note: Tests that require database are marked with TEST_WITH_DB flag
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient, createAuthHeaders } from "../helpers";

// Check if we have a test database available
const hasTestDb = !!process.env.TEST_WITH_DB;

describe("Devices API", () => {
  const client = createTestClient();

  describe("GET /api/devices", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/devices");

      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBeDefined();
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/devices", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should accept valid query parameters", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices?page=1&pageSize=10&status=online", {
        headers,
      });

      expect(res.status).toBe(200);
    });

    test("should reject invalid page parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices?page=0", { headers });

      expect(res.status).toBe(400);
    });

    test("should reject invalid pageSize parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices?pageSize=0", { headers });

      expect(res.status).toBe(400);
    });

    test("should reject invalid status parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices?status=invalid", { headers });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/devices/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/devices/test-device-id");

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/devices/test-device-id", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices/non-existent-device-id", {
        headers,
      });

      expect(res.status).toBe(404);

      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.error.code).toBe("DEVICE_NOT_FOUND");
    });
  });

  describe("GET /api/devices/:id/topics", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/devices/test-device-id/topics");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices/non-existent-device-id/topics", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("PUT /api/devices/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.put("/api/devices/test-device-id", {
        name: "Updated Name",
      });

      expect(res.status).toBe(401);
    });

    test("should reject empty name", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/devices/test-device-id",
        { name: "" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject name that is too long", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/devices/test-device-id",
        { name: "a".repeat(101) },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject location that is too long", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/devices/test-device-id",
        { location: "a".repeat(201) },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should accept valid update request", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.put(
        "/api/devices/non-existent-device",
        { name: "Valid Name", location: "Building A" },
        { headers }
      );

      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/devices/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.delete("/api/devices/test-device-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device deletion", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.delete("/api/devices/non-existent-device-id", {
        headers,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(false);
    });
  });

  describe("POST /api/devices/:id/disable", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/devices/test-device-id/disable");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post("/api/devices/non-existent-device-id/disable", undefined, {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/devices/:id/enable", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/devices/test-device-id/enable");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post("/api/devices/non-existent-device-id/enable", undefined, {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/devices/:id/regenerate-token", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/devices/test-device-id/regenerate-token");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/devices/non-existent-device-id/regenerate-token",
        undefined,
        { headers }
      );

      expect(res.status).toBe(404);
    });
  });

  describe("GET /api/devices/:id/agent", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/devices/test-device-id/agent");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent device", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/devices/non-existent-device-id/agent", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });
});
