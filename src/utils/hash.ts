/**
 * Hash a password using Bun's built-in Argon2id
 */
export async function hashPassword(password: string): Promise<string> {
  return Bun.password.hash(password, {
    algorithm: "argon2id",
    memoryCost: 65536,
    timeCost: 2,
  });
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return Bun.password.verify(password, hash);
}

/**
 * Hash an API key using SHA-256 (for fast lookups)
 */
export function hashApiKey(apiKey: string): string {
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(apiKey);
  return hasher.digest("hex");
}

/**
 * Generate a secure random API key
 */
export function generateApiKey(): string {
  const randomBytes = crypto.getRandomValues(new Uint8Array(32));
  const base64 = btoa(String.fromCharCode(...randomBytes))
    .replace(/\+/g, "")
    .replace(/\//g, "")
    .replace(/=/g, "");
  return `flora_${base64.slice(0, 40)}`;
}
