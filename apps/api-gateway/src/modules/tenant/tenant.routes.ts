
import { Router } from "express";

import { authenticate } from "../../middleware/jwt.middleware.js";
import { resolveTenant } from "../../middleware/tenant-resolution.middleware.js";
import { generalRateLimit } from "../../middleware/general-rate-limit.middleware.js";
import { authorizeRoles } from "../../middleware/authorize-roles.middleware.js";
import { authorizePermissions } from "../../middleware/authorize-permissions.middleware.js";
import {buildAuthContext} from "../../middleware/build-auth-context.middleware.js"
import {
  getTenantContext,
  getReportExportAccess
} from "./tenant.controller.js";

const router = Router();

// Every route below requires authentication, tenant resolution,
// and the general per-tenant rate limit.
router.use(authenticate);
router.use(resolveTenant);
router.use(generalRateLimit);
router.use(buildAuthContext);

router.get(
  "/context",
  authorizeRoles("merchant"),
  getTenantContext
);

router.get(
  "/reports/export-access",
  authorizePermissions("reports.export"),
  getReportExportAccess
);

export default router;
