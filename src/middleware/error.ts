import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { env } from "../config";

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class AppError extends Error {
  constructor(
    public code: string,
    message: string,
    public statusCode: number = 400,
    public details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const errorHandler: ErrorHandler = (err, c) => {
  // Handle AppError
  if (err instanceof AppError) {
    const response: ErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        ...(env.NODE_ENV === "development" && err.details
          ? { details: err.details }
          : {}),
      },
    };
    return c.json(response, err.statusCode as 400);
  }

  // Handle HTTPException from Hono
  if (err instanceof HTTPException) {
    const response: ErrorResponse = {
      error: {
        code: "HTTP_ERROR",
        message: err.message,
      },
    };
    return c.json(response, err.status);
  }

  // Handle unexpected errors
  console.error("Unexpected error:", err);

  const response: ErrorResponse = {
    error: {
      code: "INTERNAL_ERROR",
      message:
        env.NODE_ENV === "production"
          ? "An unexpected error occurred"
          : err.message || "Unknown error",
      ...(env.NODE_ENV === "development" ? { details: err.stack } : {}),
    },
  };

  return c.json(response, 500);
};
