/**
 * Integration tests for authentication API
 * Note: These tests require a running database for full functionality
 * They test the API layer validation and response format
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient, createAuthHeaders } from "../helpers";

describe("Auth API", () => {
  const client = createTestClient();

  describe("POST /api/auth/register", () => {
    test("should reject invalid email format", async () => {
      const res = await client.post("/api/auth/register", {
        email: "invalid-email",
        password: "password123",
      });

      expect(res.status).toBe(400);

      const body = await res.json();
      expect(body.success).toBe(false);
    });

    test("should reject short password", async () => {
      const res = await client.post("/api/auth/register", {
        email: "test@example.com",
        password: "short",
      });

      expect(res.status).toBe(400);

      const body = await res.json();
      expect(body.success).toBe(false);
    });

    test("should reject missing email", async () => {
      const res = await client.post("/api/auth/register", {
        password: "password123",
      });

      expect(res.status).toBe(400);
    });

    test("should reject missing password", async () => {
      const res = await client.post("/api/auth/register", {
        email: "test@example.com",
      });

      expect(res.status).toBe(400);
    });

    test("should reject empty body", async () => {
      const res = await client.post("/api/auth/register", {});

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/login", () => {
    test("should reject invalid email format", async () => {
      const res = await client.post("/api/auth/login", {
        email: "invalid-email",
        password: "password123",
      });

      expect(res.status).toBe(400);
    });

    test("should reject empty password", async () => {
      const res = await client.post("/api/auth/login", {
        email: "test@example.com",
        password: "",
      });

      expect(res.status).toBe(400);
    });

    test("should reject missing fields", async () => {
      const res = await client.post("/api/auth/login", {});

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/refresh", () => {
    test("should reject empty refresh token", async () => {
      const res = await client.post("/api/auth/refresh", {
        refreshToken: "",
      });

      expect(res.status).toBe(400);
    });

    test("should reject missing refresh token", async () => {
      const res = await client.post("/api/auth/refresh", {});

      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/auth/logout", () => {
    test("should reject empty refresh token", async () => {
      const res = await client.post("/api/auth/logout", {
        refreshToken: "",
      });

      expect(res.status).toBe(400);
    });
  });

  describe("GET /api/auth/me", () => {
    test("should reject request without auth header", async () => {
      const res = await client.get("/api/auth/me");

      expect(res.status).toBe(401);

      const body = await res.json();
      expect(body.error).toBeDefined();
    });

    test("should reject request with invalid auth format", async () => {
      const res = await client.get("/api/auth/me", {
        headers: { Authorization: "InvalidFormat token123" },
      });

      expect(res.status).toBe(401);
    });

    test("should reject request with invalid token", async () => {
      const res = await client.get("/api/auth/me", {
        headers: { Authorization: "Bearer invalid-token" },
      });

      expect(res.status).toBe(401);
    });

    // This test requires a running database
    test.skipIf(!process.env.TEST_WITH_DB)(
      "should accept request with valid token format",
      async () => {
        const headers = await createAuthHeaders("test-user-id", "test@example.com");
        const res = await client.get("/api/auth/me", { headers });

        // Will be 404 because user doesn't exist in test db, but auth passed
        // In a real scenario with db, this would be 200
        expect([200, 404]).toContain(res.status);
      }
    );
  });
});
