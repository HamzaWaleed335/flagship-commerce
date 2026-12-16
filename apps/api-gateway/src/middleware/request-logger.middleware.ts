import { pinoHttp } from "pino-http"; // <-- Named import fixes line 6 TS errors in NodeNext/ESM
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { logger } from "../config/logger.js";

export const requestLogger = pinoHttp({
  logger,

  genReqId(_req: IncomingMessage, res: ServerResponse) {
    const requestId = randomUUID();
    res.setHeader("X-Request-ID", requestId);
    return requestId;
  },

  // Keep this parameter named 'error' — it automatically catches AppError too!
  customLogLevel(_req: IncomingMessage, res: ServerResponse, error?: Error) {
    if (error || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";

    return "info";
  },
});
