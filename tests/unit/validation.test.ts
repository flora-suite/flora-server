/**
 * Unit tests for Zod validation schemas
 */

import { describe, test, expect } from "bun:test";
import { registerSchema, loginSchema, refreshSchema } from "../../src/types/api";

describe("Validation Schemas", () => {
  describe("registerSchema", () => {
    test("should validate valid registration data", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "password123",
        name: "Test User",
      });

      expect(result.success).toBe(true);
    });

    test("should validate without optional name", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "password123",
      });

      expect(result.success).toBe(true);
    });

    test("should reject invalid email", () => {
      const result = registerSchema.safeParse({
        email: "invalid-email",
        password: "password123",
      });

      expect(result.success).toBe(false);
    });

    test("should reject short password", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "short",
      });

      expect(result.success).toBe(false);
    });

    test("should reject password over 100 characters", () => {
      const result = registerSchema.safeParse({
        email: "test@example.com",
        password: "a".repeat(101),
      });

      expect(result.success).toBe(false);
    });

    test("should reject empty email", () => {
      const result = registerSchema.safeParse({
        email: "",
        password: "password123",
      });

      expect(result.success).toBe(false);
    });
  });

  describe("loginSchema", () => {
    test("should validate valid login data", () => {
      const result = loginSchema.safeParse({
        email: "test@example.com",
        password: "password123",
      });

      expect(result.success).toBe(true);
    });

    test("should reject invalid email", () => {
      const result = loginSchema.safeParse({
        email: "invalid-email",
        password: "password123",
      });

      expect(result.success).toBe(false);
    });

    test("should reject empty password", () => {
      const result = loginSchema.safeParse({
        email: "test@example.com",
        password: "",
      });

      expect(result.success).toBe(false);
    });

    test("should reject missing fields", () => {
      const result = loginSchema.safeParse({});

      expect(result.success).toBe(false);
    });
  });

  describe("refreshSchema", () => {
    test("should validate valid refresh token", () => {
      const result = refreshSchema.safeParse({
        refreshToken: "some-refresh-token-value",
      });

      expect(result.success).toBe(true);
    });

    test("should reject empty refresh token", () => {
      const result = refreshSchema.safeParse({
        refreshToken: "",
      });

      expect(result.success).toBe(false);
    });

    test("should reject missing refresh token", () => {
      const result = refreshSchema.safeParse({});

      expect(result.success).toBe(false);
    });
  });
});
