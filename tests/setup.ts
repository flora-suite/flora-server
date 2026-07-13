/**
 * Test setup and utilities
 */

// Set test environment variables before importing any modules
process.env.NODE_ENV ??= "test";
process.env.DATABASE_URL ??= "postgresql://flora:flora123@localhost:5432/flora_test";
process.env.JWT_SECRET ??= "test-secret-key-at-least-32-characters-long";
process.env.JWT_ACCESS_EXPIRES_IN ??= "15m";
process.env.JWT_REFRESH_EXPIRES_IN ??= "7d";
process.env.CORS_ORIGINS ??= "http://localhost:3000";
process.env.LOG_LEVEL ??= "error";
