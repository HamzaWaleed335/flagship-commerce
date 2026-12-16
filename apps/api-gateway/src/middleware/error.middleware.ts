import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

import { AppError } from "../errors/app-error.js";
import { logger } from "../config/logger.js";

export const errorMiddleware: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  _next
) => {
    if (res.headersSent) {
    _next(error);
    return;
  }
  let statusCode = 500;
  let code = "INTERNAL_ERROR";
  let message = "Internal server error";

  if (error instanceof AppError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
  } else if (error instanceof ZodError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Invalid request data";
  } else if (
    error instanceof SyntaxError &&
    "status" in error &&
    error.status === 400
  ) {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Malformed JSON request body";
  } else if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.too.large"
  ) {
    statusCode = 413;
    code = "PAYLOAD_TOO_LARGE";
    message = "Request body is too large";
  }

  const requestId = res.getHeader("X-Request-ID");

  if (statusCode >= 500) {
    logger.error(
      { err: error, requestId },
      "Unhandled application error"
    );
  } else {
    logger.warn(
      { code, statusCode, requestId },
      "Request rejected"
    );
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      requestId
    }
  });
};