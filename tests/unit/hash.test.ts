/**
 * Unit tests for password hashing utilities
 */

import { describe, test, expect } from "bun:test";
import { hashPassword, verifyPassword } from "../../src/utils/hash";

describe("Hash Utilities", () => {
  describe("hashPassword", () => {
    test("should hash a password", async () => {
      const password = "mySecurePassword123";
      const hash = await hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash).not.toBe(password);
      expect(hash.length).toBeGreaterThan(0);
    });

    test("should generate different hashes for same password", async () => {
      const password = "mySecurePassword123";
      const hash1 = await hashPassword(password);
      const hash2 = await hashPassword(password);

      expect(hash1).not.toBe(hash2);
    });

    test("should generate hash with argon2 prefix", async () => {
      const password = "mySecurePassword123";
      const hash = await hashPassword(password);

      expect(hash).toMatch(/^\$argon2/);
    });
  });

  describe("verifyPassword", () => {
    test("should verify correct password", async () => {
      const password = "mySecurePassword123";
      const hash = await hashPassword(password);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });

    test("should reject incorrect password", async () => {
      const password = "mySecurePassword123";
      const hash = await hashPassword(password);

      const isValid = await verifyPassword("wrongPassword", hash);
      expect(isValid).toBe(false);
    });

    test("should reject empty password", async () => {
      const password = "mySecurePassword123";
      const hash = await hashPassword(password);

      const isValid = await verifyPassword("", hash);
      expect(isValid).toBe(false);
    });

    test("should handle special characters in password", async () => {
      const password = "p@$$w0rd!#$%^&*()_+{}|:<>?";
      const hash = await hashPassword(password);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });

    test("should handle unicode characters in password", async () => {
      const password = "密码123パスワード";
      const hash = await hashPassword(password);

      const isValid = await verifyPassword(password, hash);
      expect(isValid).toBe(true);
    });
  });
});
