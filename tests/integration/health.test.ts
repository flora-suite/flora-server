/**
 * Integration tests for health check endpoint
 */

import { describe, test, expect } from "bun:test";
import "../setup";
import { createTestClient } from "../helpers";

describe("Health Check API", () => {
  const client = createTestClient();

  describe("GET /api/health", () => {
    test("should return 200 with status ok", async () => {
      const res = await client.get("/api/health");

      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.status).toBe("ok");
      expect(body.timestamp).toBeDefined();
    });

    test("should return valid ISO timestamp", async () => {
      const res = await client.get("/api/health");
      const body = await res.json();

      const timestamp = new Date(body.timestamp);
      expect(timestamp.toString()).not.toBe("Invalid Date");
    });
  });

  describe("GET /", () => {
    test("should return server info", async () => {
      const res = await client.get("/");

      expect(res.status).toBe(200);

      const body = await res.json();
      expect(body.name).toBe("Flora Server");
      expect(body.version).toBeDefined();
    });
  });

  describe("404 Not Found", () => {
    test("should return 404 for unknown routes", async () => {
      const res = await client.get("/api/unknown-route");

      expect(res.status).toBe(404);

      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.error.code).toBe("NOT_FOUND");
    });
  });
});
