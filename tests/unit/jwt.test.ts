/**
 * Unit tests for JWT utilities
 */

import { describe, test, expect, beforeAll } from "bun:test";
import "../setup";
import {
  generateAccessToken,
  verifyAccessToken,
  getRefreshTokenExpiry,
} from "../../src/utils/jwt";

describe("JWT Utilities", () => {
  describe("generateAccessToken", () => {
    test("should generate a valid JWT token", async () => {
      const userId = "user123";
      const email = "test@example.com";

      const token = await generateAccessToken(userId, email);

      expect(token).toBeDefined();
      expect(typeof token).toBe("string");
      expect(token.split(".")).toHaveLength(3);
    });

    test("should generate different tokens for different users", async () => {
      const token1 = await generateAccessToken("user1", "user1@example.com");
      const token2 = await generateAccessToken("user2", "user2@example.com");

      expect(token1).not.toBe(token2);
    });
  });

  describe("verifyAccessToken", () => {
    test("should verify a valid token", async () => {
      const userId = "user123";
      const email = "test@example.com";

      const token = await generateAccessToken(userId, email);
      const payload = await verifyAccessToken(token);

      expect(payload).not.toBeNull();
      expect(payload?.sub).toBe(userId);
      expect(payload?.email).toBe(email);
    });

    test("should return null for invalid token", async () => {
      const payload = await verifyAccessToken("invalid-token");
      expect(payload).toBeNull();
    });

    test("should return null for tampered token", async () => {
      const token = await generateAccessToken("user123", "test@example.com");
      const tamperedToken = token.slice(0, -5) + "xxxxx";

      const payload = await verifyAccessToken(tamperedToken);
      expect(payload).toBeNull();
    });

    test("should return null for empty token", async () => {
      const payload = await verifyAccessToken("");
      expect(payload).toBeNull();
    });

    test("should include iat and exp in payload", async () => {
      const token = await generateAccessToken("user123", "test@example.com");
      const payload = await verifyAccessToken(token);

      expect(payload?.iat).toBeDefined();
      expect(payload?.exp).toBeDefined();
      expect(typeof payload?.iat).toBe("number");
      expect(typeof payload?.exp).toBe("number");
      expect(payload!.exp).toBeGreaterThan(payload!.iat);
    });
  });

  describe("getRefreshTokenExpiry", () => {
    test("should return a future date", () => {
      const expiry = getRefreshTokenExpiry();
      const now = new Date();

      expect(expiry).toBeInstanceOf(Date);
      expect(expiry.getTime()).toBeGreaterThan(now.getTime());
    });

    test("should return date approximately 7 days in the future", () => {
      const expiry = getRefreshTokenExpiry();
      const now = new Date();
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

      const diff = expiry.getTime() - now.getTime();
      // Allow 1 second tolerance
      expect(diff).toBeGreaterThan(sevenDaysMs - 1000);
      expect(diff).toBeLessThan(sevenDaysMs + 1000);
    });
  });
});
