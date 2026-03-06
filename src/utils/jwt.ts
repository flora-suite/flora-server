import { sign, verify } from "hono/jwt";
import { env } from "../config";

export interface JWTPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
  [key: string]: unknown;
}

/**
 * Parse duration string to seconds
 * e.g., "15m" -> 900, "7d" -> 604800
 */
function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }

  const value = parseInt(match[1]!, 10);
  const unit = match[2];

  switch (unit) {
    case "s":
      return value;
    case "m":
      return value * 60;
    case "h":
      return value * 60 * 60;
    case "d":
      return value * 60 * 60 * 24;
    default:
      throw new Error(`Unknown duration unit: ${unit}`);
  }
}

/**
 * Generate an access token (short-lived)
 */
export async function generateAccessToken(
  userId: string,
  email: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = parseDuration(env.JWT_ACCESS_EXPIRES_IN);

  const payload: JWTPayload = {
    sub: userId,
    email,
    iat: now,
    exp: now + expiresIn,
  };

  return sign(payload, env.JWT_SECRET);
}

/**
 * Verify and decode an access token
 */
export async function verifyAccessToken(
  token: string
): Promise<JWTPayload | null> {
  try {
    const payload = await verify(token, env.JWT_SECRET);
    return payload as JWTPayload;
  } catch {
    return null;
  }
}

/**
 * Get refresh token expiration date
 */
export function getRefreshTokenExpiry(): Date {
  const expiresIn = parseDuration(env.JWT_REFRESH_EXPIRES_IN);
  return new Date(Date.now() + expiresIn * 1000);
}
