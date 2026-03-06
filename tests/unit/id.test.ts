/**
 * Unit tests for ID generation utilities
 */

import { describe, test, expect } from "bun:test";
import { generateId, generateShortId, generateToken } from "../../src/utils/id";

describe("ID Utilities", () => {
  describe("generateId", () => {
    test("should generate a 21 character ID by default", () => {
      const id = generateId();
      expect(id).toHaveLength(21);
    });

    test("should generate ID with custom length", () => {
      const id = generateId(10);
      expect(id).toHaveLength(10);
    });

    test("should generate unique IDs", () => {
      const ids = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        ids.add(generateId());
      }
      expect(ids.size).toBe(1000);
    });

    test("should only contain URL-safe characters", () => {
      const id = generateId();
      expect(id).toMatch(/^[A-Za-z0-9_-]+$/);
    });
  });

  describe("generateShortId", () => {
    test("should generate a 12 character ID", () => {
      const id = generateShortId();
      expect(id).toHaveLength(12);
    });

    test("should generate unique short IDs", () => {
      const ids = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        ids.add(generateShortId());
      }
      expect(ids.size).toBe(1000);
    });
  });

  describe("generateToken", () => {
    test("should generate a 32 character token", () => {
      const token = generateToken();
      expect(token).toHaveLength(32);
    });

    test("should generate unique tokens", () => {
      const tokens = new Set<string>();
      for (let i = 0; i < 1000; i++) {
        tokens.add(generateToken());
      }
      expect(tokens.size).toBe(1000);
    });
  });
});
