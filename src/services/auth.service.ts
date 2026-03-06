import { userRepository } from "../repositories";
import { AppError } from "../middleware";
import {
  generateId,
  generateToken,
  hashPassword,
  verifyPassword,
  generateAccessToken,
  getRefreshTokenExpiry,
} from "../utils";
import type { User } from "../db/schema";
import type {
  RegisterInput,
  LoginInput,
  AuthResponse,
  UserResponse,
  TokenResponse,
} from "../types";

function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar: user.avatar,
    emailVerified: user.emailVerified,
    createdAt: user.createdAt.toISOString(),
  };
}

export const authService = {
  /**
   * Register a new user
   */
  async register(input: RegisterInput): Promise<AuthResponse> {
    // Check if email already exists
    const existing = await userRepository.findByEmail(input.email);
    if (existing) {
      throw new AppError(
        "AUTH_EMAIL_EXISTS",
        "Email already registered",
        409
      );
    }

    // Hash password
    const passwordHash = await hashPassword(input.password);

    // Create user
    const user = await userRepository.create({
      id: generateId(),
      email: input.email,
      passwordHash,
      name: input.name,
    });

    // Generate tokens
    const accessToken = await generateAccessToken(user.id, user.email);
    const refreshToken = generateToken();

    // Store refresh token
    await userRepository.createRefreshToken({
      id: generateId(),
      userId: user.id,
      token: refreshToken,
      expiresAt: getRefreshTokenExpiry(),
    });

    return {
      user: toUserResponse(user),
      accessToken,
      refreshToken,
    };
  },

  /**
   * Login user
   */
  async login(input: LoginInput): Promise<AuthResponse> {
    // Find user
    const user = await userRepository.findByEmail(input.email);
    if (!user) {
      throw new AppError(
        "AUTH_INVALID_CREDENTIALS",
        "Invalid email or password",
        401
      );
    }

    // Verify password
    const isValid = await verifyPassword(input.password, user.passwordHash);
    if (!isValid) {
      throw new AppError(
        "AUTH_INVALID_CREDENTIALS",
        "Invalid email or password",
        401
      );
    }

    // Generate tokens
    const accessToken = await generateAccessToken(user.id, user.email);
    const refreshToken = generateToken();

    // Store refresh token
    await userRepository.createRefreshToken({
      id: generateId(),
      userId: user.id,
      token: refreshToken,
      expiresAt: getRefreshTokenExpiry(),
    });

    return {
      user: toUserResponse(user),
      accessToken,
      refreshToken,
    };
  },

  /**
   * Refresh access token
   */
  async refresh(refreshToken: string): Promise<TokenResponse> {
    // Find and validate refresh token
    const tokenData = await userRepository.findRefreshToken(refreshToken);
    if (!tokenData) {
      throw new AppError(
        "AUTH_INVALID_REFRESH_TOKEN",
        "Invalid or expired refresh token",
        401
      );
    }

    // Get user
    const user = await userRepository.findById(tokenData.userId);
    if (!user) {
      throw new AppError("AUTH_USER_NOT_FOUND", "User not found", 404);
    }

    // Delete old refresh token
    await userRepository.deleteRefreshToken(refreshToken);

    // Generate new tokens
    const newAccessToken = await generateAccessToken(user.id, user.email);
    const newRefreshToken = generateToken();

    // Store new refresh token
    await userRepository.createRefreshToken({
      id: generateId(),
      userId: user.id,
      token: newRefreshToken,
      expiresAt: getRefreshTokenExpiry(),
    });

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  },

  /**
   * Logout - invalidate refresh token
   */
  async logout(refreshToken: string): Promise<void> {
    await userRepository.deleteRefreshToken(refreshToken);
  },

  /**
   * Get current user by ID
   */
  async getCurrentUser(userId: string): Promise<UserResponse> {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw new AppError("AUTH_USER_NOT_FOUND", "User not found", 404);
    }
    return toUserResponse(user);
  },
};
