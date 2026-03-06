import { nanoid } from "nanoid";

/**
 * Generate a unique ID using nanoid
 * Default length is 21 characters
 */
export function generateId(size?: number): string {
  return nanoid(size);
}

/**
 * Generate a short ID (12 characters)
 * Suitable for user-facing IDs
 */
export function generateShortId(): string {
  return nanoid(12);
}

/**
 * Generate a token (32 characters)
 * Suitable for refresh tokens
 */
export function generateToken(): string {
  return nanoid(32);
}
