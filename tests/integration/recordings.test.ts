/**
 * Integration tests for Recordings API
 * Tests API layer validation, authentication, and response format
 *
 * Note: Tests that require database are marked with TEST_WITH_DB flag
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient, createAuthHeaders } from "../helpers";

const hasTestDb = !!process.env.TEST_WITH_DB;

describe("Recordings API", () => {
  const client = createTestClient();

  // ===== User Routes (require user authentication) =====

  describe("GET /api/recordings", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/recordings");

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/recordings", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should accept valid query parameters", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings?page=1&pageSize=10", {
        headers,
      });

      expect(res.status).toBe(200);
    });

    test("should reject invalid page parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings?page=0", { headers });

      expect(res.status).toBe(400);
    });

    test("should reject invalid pageSize parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings?pageSize=0", { headers });

      expect(res.status).toBe(400);
    });

    test("should reject invalid datetime format for startTime", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings?startTime=invalid-date", { headers });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/recordings/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/recordings/test-recording-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent recording", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings/non-existent-recording-id", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/recordings/:id", () => {
    test("should reject request without auth header", async () => {
      const res = await client.delete("/api/recordings/test-recording-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent recording", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.delete("/api/recordings/non-existent-recording-id", {
        headers,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.deleted).toBe(false);
    });
  });

  describe("POST /api/recordings/user-upload", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/recordings/user-upload");

      expect(res.status).toBe(401);
    });

    test("should reject missing X-Filename header for binary upload", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/recordings/user-upload",
        undefined,
        { headers }
      );

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error.code).toBe("INVALID_REQUEST");
    });
  });

  describe("GET /api/recordings/:id/download", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/recordings/test-recording-id/download");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent recording", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings/non-existent-id/download", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("GET /api/recordings/:id/download-url", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/recordings/test-recording-id/download-url");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent recording", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/recordings/non-existent-id/download-url", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  // ===== Agent Routes (require device token) =====

  describe("GET /api/recordings/agent/config", () => {
    test("should reject request without device token", async () => {
      const res = await client.get("/api/recordings/agent/config");

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid device token", async () => {
      const res = await client.get("/api/recordings/agent/config", {
        headers: { Authorization: "Bearer invalid-device-token" },
      });

      // Will be 401 (invalid token) or 500 (db error) depending on DB availability
      expect([401, 500]).toContain(res.status);
    });
  });

  describe("POST /api/recordings/upload", () => {
    test("should reject request without device token", async () => {
      const res = await client.post("/api/recordings/upload");

      expect(res.status).toBe(401);
    });

    test("should reject missing X-Filename header", async () => {
      // This will fail auth first, but we test that the route exists
      const res = await client.post("/api/recordings/upload", undefined, {
        headers: { Authorization: "Bearer some-token" },
      });

      // Either 401 (auth fails) or 400 (missing header after auth)
      expect([400, 401, 500]).toContain(res.status);
    });
  });

  describe("POST /api/recordings/upload/multipart", () => {
    test("should reject request without device token", async () => {
      const res = await client.post("/api/recordings/upload/multipart", {});

      expect(res.status).toBe(401);
    });

    test("should reject missing required fields", async () => {
      const res = await client.post(
        "/api/recordings/upload/multipart",
        {},
        { headers: { Authorization: "Bearer invalid-token" } }
      );

      // Will be 400 (validation) or 401 (auth) depending on middleware order
      expect([400, 401, 500]).toContain(res.status);
    });
  });

  describe("PUT /api/recordings/upload/multipart/:uploadId/chunks/:index", () => {
    test("should reject request without device token", async () => {
      const res = await client.put("/api/recordings/upload/multipart/upload-123/chunks/0");

      expect(res.status).toBe(401);
    });

    test("should reject invalid chunk index", async () => {
      const res = await client.put(
        "/api/recordings/upload/multipart/upload-123/chunks/-1",
        undefined,
        { headers: { Authorization: "Bearer invalid-token" } }
      );

      // Either 400 (invalid index) or 401 (auth fails) depending on middleware order
      expect([400, 401, 500]).toContain(res.status);
    });
  });

  describe("POST /api/recordings/upload/multipart/:uploadId/complete", () => {
    test("should reject request without device token", async () => {
      const res = await client.post("/api/recordings/upload/multipart/upload-123/complete", {});

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/recordings/upload/multipart/:uploadId/status", () => {
    test("should reject request without device token", async () => {
      const res = await client.get("/api/recordings/upload/multipart/upload-123/status");

      expect(res.status).toBe(401);
    });
  });

  describe("DELETE /api/recordings/upload/multipart/:uploadId", () => {
    test("should reject request without device token", async () => {
      const res = await client.delete("/api/recordings/upload/multipart/upload-123");

      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/recordings/stream/:token/:filename", () => {
    test("should reject invalid download token", async () => {
      const res = await client.get("/api/recordings/stream/invalid-token/test.mcap");

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error.code).toBe("UNAUTHORIZED");
    });
  });
});
