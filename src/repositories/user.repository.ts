import { eq, and, gt } from "drizzle-orm";
import { db } from "../db";
import { users, refreshTokens, type User, type NewUser } from "../db/schema";

export const userRepository = {
  /**
   * Find user by ID
   */
  async findById(id: string): Promise<User | null> {
    const result = await db.select().from(users).where(eq(users.id, id));
    return result[0] ?? null;
  },

  /**
   * Find user by email
   */
  async findByEmail(email: string): Promise<User | null> {
    const result = await db.select().from(users).where(eq(users.email, email));
    return result[0] ?? null;
  },

  /**
   * Create a new user
   */
  async create(data: NewUser): Promise<User> {
    const result = await db.insert(users).values(data).returning();
    return result[0]!;
  },

  /**
   * Update user
   */
  async update(
    id: string,
    data: Partial<Omit<User, "id" | "createdAt">>
  ): Promise<User | null> {
    const result = await db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return result[0] ?? null;
  },

  /**
   * Delete user
   */
  async delete(id: string): Promise<boolean> {
    const result = await db.delete(users).where(eq(users.id, id)).returning();
    return result.length > 0;
  },

  /**
   * Create refresh token
   */
  async createRefreshToken(data: {
    id: string;
    userId: string;
    token: string;
    expiresAt: Date;
  }): Promise<void> {
    await db.insert(refreshTokens).values(data);
  },

  /**
   * Find valid refresh token
   */
  async findRefreshToken(
    token: string
  ): Promise<{ userId: string; expiresAt: Date } | null> {
    const result = await db
      .select({
        userId: refreshTokens.userId,
        expiresAt: refreshTokens.expiresAt,
      })
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.token, token),
          gt(refreshTokens.expiresAt, new Date())
        )
      );
    return result[0] ?? null;
  },

  /**
   * Delete refresh token
   */
  async deleteRefreshToken(token: string): Promise<void> {
    await db.delete(refreshTokens).where(eq(refreshTokens.token, token));
  },

  /**
   * Delete all refresh tokens for a user
   */
  async deleteAllRefreshTokens(userId: string): Promise<void> {
    await db.delete(refreshTokens).where(eq(refreshTokens.userId, userId));
  },
};
