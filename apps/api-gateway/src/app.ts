import express from "express";
import helmet from "helmet";
import cors from "cors";

import { env } from "./config/env.js";
import healthRoutes from "./modules/health/health.routes.js";
import authTestRoutes from "./modules/auth/auth.routes.js";
import { notFoundMiddleware } from "./middleware/not-found.middleware.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { requestLogger } from "./middleware/request-logger.middleware.js";
import tenantRoutes from "./modules/tenant/tenant.routes.js";
import { stripUntrustedHeaders } from "./middleware/strip-untrusted-headers.middleware.js";


const app = express();

app.use(requestLogger);
// 1. Security headers
app.use(helmet());
app.use(stripUntrustedHeaders);
// 2. CORS policy
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true
  })
);

// 3. Request body parsing and size limits
app.use(
  express.json({
    limit: "100kb",
    verify: (req, _res, buffer) => {
      req.rawBody = Buffer.from(buffer);
    }
  })
);

// 4. Application routes
app.use("/health", healthRoutes);
app.use("/auth", authTestRoutes);
app.use("/tenant", tenantRoutes);

// 5. Unknown routes
app.use(notFoundMiddleware);

// 6. Centralized error handler
app.use(errorMiddleware);

export default app;