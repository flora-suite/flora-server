/**
 * Unit tests for error handling middleware
 */

import { describe, test, expect } from "bun:test";
import { AppError } from "../../src/middleware/error";

describe("AppError", () => {
  test("should create error with required fields", () => {
    const error = new AppError("TEST_ERROR", "Test error message");

    expect(error.code).toBe("TEST_ERROR");
    expect(error.message).toBe("Test error message");
    expect(error.statusCode).toBe(400);
    expect(error.name).toBe("AppError");
  });

  test("should create error with custom status code", () => {
    const error = new AppError("NOT_FOUND", "Resource not found", 404);

    expect(error.code).toBe("NOT_FOUND");
    expect(error.message).toBe("Resource not found");
    expect(error.statusCode).toBe(404);
  });

  test("should create error with details", () => {
    const details = { id: "123", field: "email" };
    const error = new AppError("VALIDATION_ERROR", "Invalid input", 400, details);

    expect(error.code).toBe("VALIDATION_ERROR");
    expect(error.details).toEqual(details);
  });

  test("should be an instance of Error", () => {
    const error = new AppError("TEST_ERROR", "Test message");

    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(AppError);
  });

  test("should have a stack trace", () => {
    const error = new AppError("TEST_ERROR", "Test message");

    expect(error.stack).toBeDefined();
  });
});
