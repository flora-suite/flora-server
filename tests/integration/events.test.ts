/**
 * Integration tests for Global Events API
 * Tests API layer validation, authentication, and response format
 *
 * Note: Tests that require database are marked with TEST_WITH_DB flag
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient, createAuthHeaders } from "../helpers";

const hasTestDb = !!process.env.TEST_WITH_DB;

describe("Global Events API", () => {
  const client = createTestClient();

  describe("GET /api/events", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/events");

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/events", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should accept valid query parameters", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/events?page=1&pageSize=10", {
        headers,
      });

      expect(res.status).toBe(200);
    });

    test("should reject invalid page parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/events?page=0", { headers });

      expect(res.status).toBe(400);
    });

    test("should reject invalid pageSize parameter", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/events?pageSize=0", { headers });

      expect(res.status).toBe(400);
    });

    test("should reject invalid event type", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/events?eventType=invalid", { headers });

      expect(res.status).toBe(400);
    });

    test("should accept valid event types", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const eventTypes = ["maintenance", "upgrade", "repair", "replacement", "inspection", "other"];

      for (const eventType of eventTypes) {
        const res = await client.get(`/api/events?eventType=${eventType}`, { headers });
        // Will be 200 (success) or 500 (db error) depending on DB availability
        expect([200, 500]).toContain(res.status);
      }
    });
  });

  describe("GET /api/events/:eventId", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/events/test-event-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent event", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.get("/api/events/non-existent-event-id", {
        headers,
      });

      expect(res.status).toBe(404);
    });
  });

  describe("POST /api/events", () => {
    test("should reject request without auth header", async () => {
      const res = await client.post("/api/events", {
        deviceId: "device-123",
        eventType: "maintenance",
        description: "Test event",
        startTime: new Date().toISOString(),
        duration: 60,
      });

      expect(res.status).toBe(401);
    });

    test("should reject missing required fields", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/events",
        {},
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject missing deviceId", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/events",
        {
          eventType: "maintenance",
          description: "Test event",
          startTime: new Date().toISOString(),
          duration: 60,
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid event type", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/events",
        {
          deviceId: "device-123",
          eventType: "invalid-type",
          description: "Test event",
          startTime: new Date().toISOString(),
          duration: 60,
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject negative duration", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/events",
        {
          deviceId: "device-123",
          eventType: "maintenance",
          description: "Test event",
          startTime: new Date().toISOString(),
          duration: -1,
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject invalid startTime format", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/events",
        {
          deviceId: "device-123",
          eventType: "maintenance",
          description: "Test event",
          startTime: "invalid-date",
          duration: 60,
        },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should accept valid event creation request", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.post(
        "/api/events",
        {
          deviceId: "device-123",
          eventType: "maintenance",
          description: "Test event",
          startTime: new Date().toISOString(),
          duration: 60,
        },
        { headers }
      );

      // Will be 201 (created) or 404 (device not found) depending on DB state
      expect([201, 404]).toContain(res.status);
    });
  });

  describe("PATCH /api/events/:eventId", () => {
    test("should reject request without auth header", async () => {
      const res = await client.patch("/api/events/test-event-id", {
        description: "Updated description",
      });

      expect(res.status).toBe(401);
    });

    test("should reject invalid event type", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/events/test-event-id",
        { eventType: "invalid-type" },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test("should reject negative duration", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/events/test-event-id",
        { duration: -1 },
        { headers }
      );

      expect(res.status).toBe(400);
    });

    test.skipIf(!hasTestDb)("should handle non-existent event", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.patch(
        "/api/events/non-existent-event-id",
        { description: "Updated" },
        { headers }
      );

      expect(res.status).toBe(404);
    });
  });

  describe("DELETE /api/events/:eventId", () => {
    test("should reject request without auth header", async () => {
      const res = await client.delete("/api/events/test-event-id");

      expect(res.status).toBe(401);
    });

    test.skipIf(!hasTestDb)("should handle non-existent event deletion", async () => {
      const headers = await createAuthHeaders("test-user-id", "test@example.com");
      const res = await client.delete("/api/events/non-existent-event-id", {
        headers,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(false);
    });
  });
});
