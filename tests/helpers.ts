/**
 * Test helper utilities
 */

import { app } from "../src/app";
import { generateAccessToken, generateToken, generateId } from "../src/utils";

/**
 * Create a test client for making HTTP requests
 */
export function createTestClient() {
  return {
    /**
     * Make a GET request
     */
    async get(path: string, options?: { headers?: Record<string, string> }) {
      const res = await app.request(path, {
        method: "GET",
        headers: options?.headers,
      });
      return {
        status: res.status,
        json: async () => res.json(),
        text: async () => res.text(),
      };
    },

    /**
     * Make a POST request
     */
    async post(
      path: string,
      body?: unknown,
      options?: { headers?: Record<string, string> }
    ) {
      const res = await app.request(path, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return {
        status: res.status,
        json: async () => res.json(),
        text: async () => res.text(),
      };
    },

    /**
     * Make a PUT request
     */
    async put(
      path: string,
      body?: unknown,
      options?: { headers?: Record<string, string> }
    ) {
      const res = await app.request(path, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return {
        status: res.status,
        json: async () => res.json(),
        text: async () => res.text(),
      };
    },

    /**
     * Make a DELETE request
     */
    async delete(path: string, options?: { headers?: Record<string, string> }) {
      const res = await app.request(path, {
        method: "DELETE",
        headers: options?.headers,
      });
      return {
        status: res.status,
        json: async () => res.json(),
        text: async () => res.text(),
      };
    },

    /**
     * Make a PATCH request
     */
    async patch(
      path: string,
      body?: unknown,
      options?: { headers?: Record<string, string> }
    ) {
      const res = await app.request(path, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      return {
        status: res.status,
        json: async () => res.json(),
        text: async () => res.text(),
      };
    },
  };
}

/**
 * Generate a mock user for testing
 */
export function createMockUser(overrides?: Partial<{
  id: string;
  email: string;
  name: string;
}>) {
  const id = overrides?.id ?? generateId();
  return {
    id,
    email: overrides?.email ?? `test-${id}@example.com`,
    name: overrides?.name ?? "Test User",
    password: "password123",
  };
}

/**
 * Generate auth headers for testing protected routes
 */
export async function createAuthHeaders(userId: string, email: string) {
  const token = await generateAccessToken(userId, email);
  return {
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Generate a mock refresh token
 */
export function createMockRefreshToken() {
  return generateToken();
}

/**
 * Wait for a specified duration (useful for async tests)
 */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
