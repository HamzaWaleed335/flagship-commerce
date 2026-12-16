
import { Router } from "express";

import { authenticate } from "../../middleware/jwt.middleware.js";
import { resolveTenant } from "../../middleware/tenant-resolution.middleware.js";
import { getTenantContext } from "./tenant.controller.js";

const router = Router();

router.get(
  "/context",
  authenticate,
  resolveTenant,
  getTenantContext
);

export default router;
