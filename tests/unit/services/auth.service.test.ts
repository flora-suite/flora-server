/**
 * Unit tests for auth.service.ts
 */

import { describe, test, expect, beforeEach, mock, spyOn } from "bun:test";
import "../../setup";
import { AppError } from "../../../src/middleware/error";
import {
  createMockUserRepository,
  resetMockStore,
  getMockStore,
} from "../../mocks";
import { createTestUser, createTestRefreshToken } from "../../mocks/factories";
import { generateId, hashPassword, generateToken } from "../../../src/utils";

// Type for the auth service module
type AuthServiceModule = typeof import("../../../src/services/auth.service");

describe("AuthService", () => {
  let authService: AuthServiceModule["authService"];
  let mockUserRepository: ReturnType<typeof createMockUserRepository>;

  beforeEach(async () => {
    // Reset mock store before each test
    resetMockStore();
    mockUserRepository = createMockUserRepository();

    // Mock the userRepository module
    mock.module("../../../src/repositories", () => ({
      userRepository: mockUserRepository,
    }));

    // Re-import auth service to use mocked repository
    const module = await import("../../../src/services/auth.service");
    authService = module.authService;
  });

  describe("register", () => {
    test("should successfully register a new user", async () => {
      const input = {
        email: "newuser@test.com",
        password: "securePassword123",
        name: "New User",
      };

      const result = await authService.register(input);

      expect(result).toBeDefined();
      expect(result.user.email).toBe(input.email);
      expect(result.user.name).toBe(input.name);
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(typeof result.accessToken).toBe("string");
      expect(typeof result.refreshToken).toBe("string");
    });

    test("should throw error if email already exists", async () => {
      // Create existing user
      const existingUser = createTestUser({ email: "existing@test.com" });
      getMockStore().users.set(existingUser.id, existingUser);

      const input = {
        email: "existing@test.com",
        password: "securePassword123",
      };

      await expect(authService.register(input)).rejects.toThrow(AppError);

      try {
        await authService.register(input);
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_EMAIL_EXISTS");
        expect((error as AppError).statusCode).toBe(409);
      }
    });

    test("should hash the password before storing", async () => {
      const input = {
        email: "hashtest@test.com",
        password: "myPlainPassword",
      };

      await authService.register(input);

      // Get the stored user
      const users = Array.from(getMockStore().users.values());
      const storedUser = users.find((u) => u.email === input.email);

      expect(storedUser).toBeDefined();
      expect(storedUser!.passwordHash).not.toBe(input.password);
      expect(storedUser!.passwordHash).toMatch(/^\$argon2/);
    });

    test("should create a refresh token", async () => {
      const input = {
        email: "tokentest@test.com",
        password: "securePassword123",
      };

      const result = await authService.register(input);

      // Check refresh token was stored
      const refreshTokens = getMockStore().refreshTokens;
      expect(refreshTokens.size).toBe(1);

      const storedToken = Array.from(refreshTokens.values())[0];
      expect(storedToken).toBeDefined();
      expect(storedToken!.token).toBe(result.refreshToken);
    });

    test("should register user without name", async () => {
      const input = {
        email: "noname@test.com",
        password: "securePassword123",
      };

      const result = await authService.register(input);

      expect(result.user.email).toBe(input.email);
      expect(result.user.name).toBeNull();
    });
  });

  describe("login", () => {
    test("should successfully login with correct credentials", async () => {
      // Create user with known password
      const password = "correctPassword123";
      const hashedPassword = await hashPassword(password);
      const user = createTestUser({
        email: "login@test.com",
        passwordHash: hashedPassword,
      });
      getMockStore().users.set(user.id, user);

      const input = {
        email: "login@test.com",
        password: password,
      };

      const result = await authService.login(input);

      expect(result).toBeDefined();
      expect(result.user.email).toBe(input.email);
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    test("should throw error for non-existent email", async () => {
      const input = {
        email: "nonexistent@test.com",
        password: "anyPassword",
      };

      try {
        await authService.login(input);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_INVALID_CREDENTIALS");
        expect((error as AppError).statusCode).toBe(401);
      }
    });

    test("should throw error for incorrect password", async () => {
      const password = "correctPassword123";
      const hashedPassword = await hashPassword(password);
      const user = createTestUser({
        email: "wrongpass@test.com",
        passwordHash: hashedPassword,
      });
      getMockStore().users.set(user.id, user);

      const input = {
        email: "wrongpass@test.com",
        password: "wrongPassword",
      };

      try {
        await authService.login(input);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_INVALID_CREDENTIALS");
        expect((error as AppError).statusCode).toBe(401);
      }
    });

    test("should create new refresh token on login", async () => {
      const password = "testPassword123";
      const hashedPassword = await hashPassword(password);
      const user = createTestUser({
        email: "refreshlogin@test.com",
        passwordHash: hashedPassword,
      });
      getMockStore().users.set(user.id, user);

      const input = {
        email: "refreshlogin@test.com",
        password: password,
      };

      const result = await authService.login(input);

      // Check refresh token was created
      const refreshTokens = getMockStore().refreshTokens;
      expect(refreshTokens.size).toBe(1);

      const storedToken = Array.from(refreshTokens.values())[0];
      expect(storedToken!.token).toBe(result.refreshToken);
      expect(storedToken!.userId).toBe(user.id);
    });
  });

  describe("refresh", () => {
    test("should successfully refresh tokens", async () => {
      // Create user and refresh token
      const user = createTestUser({ email: "refresh@test.com" });
      getMockStore().users.set(user.id, user);

      const refreshToken = createTestRefreshToken({
        userId: user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      });
      getMockStore().refreshTokens.set(refreshToken.token, refreshToken);

      const result = await authService.refresh(refreshToken.token);

      expect(result).toBeDefined();
      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.refreshToken).not.toBe(refreshToken.token); // New token
    });

    test("should throw error for invalid refresh token", async () => {
      try {
        await authService.refresh("invalid-token");
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_INVALID_REFRESH_TOKEN");
        expect((error as AppError).statusCode).toBe(401);
      }
    });

    test("should throw error for expired refresh token", async () => {
      const user = createTestUser({ email: "expired@test.com" });
      getMockStore().users.set(user.id, user);

      const expiredToken = createTestRefreshToken({
        userId: user.id,
        expiresAt: new Date(Date.now() - 1000), // Expired
      });
      getMockStore().refreshTokens.set(expiredToken.token, expiredToken);

      try {
        await authService.refresh(expiredToken.token);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_INVALID_REFRESH_TOKEN");
      }
    });

    test("should delete old refresh token after refresh", async () => {
      const user = createTestUser({ email: "deleteold@test.com" });
      getMockStore().users.set(user.id, user);

      const oldToken = createTestRefreshToken({ userId: user.id });
      getMockStore().refreshTokens.set(oldToken.token, oldToken);

      await authService.refresh(oldToken.token);

      // Old token should be deleted
      expect(getMockStore().refreshTokens.has(oldToken.token)).toBe(false);
    });

    test("should throw error if user not found", async () => {
      // Create refresh token without corresponding user
      const refreshToken = createTestRefreshToken({
        userId: "nonexistent-user-id",
      });
      getMockStore().refreshTokens.set(refreshToken.token, refreshToken);

      try {
        await authService.refresh(refreshToken.token);
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_USER_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });
  });

  describe("logout", () => {
    test("should successfully delete refresh token", async () => {
      const user = createTestUser({ email: "logout@test.com" });
      getMockStore().users.set(user.id, user);

      const refreshToken = createTestRefreshToken({ userId: user.id });
      getMockStore().refreshTokens.set(refreshToken.token, refreshToken);

      // Verify token exists
      expect(getMockStore().refreshTokens.size).toBe(1);

      await authService.logout(refreshToken.token);

      // Token should be deleted
      expect(getMockStore().refreshTokens.size).toBe(0);
    });

    test("should not throw error for non-existent token", async () => {
      // Should complete without error
      await authService.logout("nonexistent-token");
    });
  });

  describe("getCurrentUser", () => {
    test("should return user response for valid user ID", async () => {
      const user = createTestUser({
        email: "current@test.com",
        name: "Current User",
      });
      getMockStore().users.set(user.id, user);

      const result = await authService.getCurrentUser(user.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(user.id);
      expect(result.email).toBe(user.email);
      expect(result.name).toBe(user.name);
      expect(result.createdAt).toBeDefined();
      // Should not include password hash
      expect((result as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
    });

    test("should throw error for non-existent user", async () => {
      try {
        await authService.getCurrentUser("nonexistent-id");
        expect(true).toBe(false); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(AppError);
        expect((error as AppError).code).toBe("AUTH_USER_NOT_FOUND");
        expect((error as AppError).statusCode).toBe(404);
      }
    });

    test("should return correct user fields", async () => {
      const user = createTestUser({
        email: "fields@test.com",
        name: "Field Test User",
        avatar: "https://example.com/avatar.png",
        emailVerified: true,
      });
      getMockStore().users.set(user.id, user);

      const result = await authService.getCurrentUser(user.id);

      expect(result.id).toBe(user.id);
      expect(result.email).toBe(user.email);
      expect(result.name).toBe(user.name);
      expect(result.avatar).toBe(user.avatar);
      expect(result.emailVerified).toBe(true);
      expect(result.createdAt).toBeDefined();
    });
  });
});
