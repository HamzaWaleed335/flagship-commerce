
import { Router } from "express";

import { authenticate } from "../../middleware/jwt.middleware.js";
import { resolveTenant } from "../../middleware/tenant-resolution.middleware.js";
import { authorizeRoles } from "../../middleware/authorize-roles.middleware.js";
import { getTenantContext,getReportExportAccess  } from "./tenant.controller.js";
import { authorizePermissions } from "../../middleware/authorize-permissions.middleware.js";

const router = Router();

router.get(
  "/context",
  authenticate,
  resolveTenant,
  authorizeRoles("merchant"),
  getTenantContext
);
router.get(
  "/reports/export-access",
  authenticate,
  resolveTenant,
  authorizePermissions("reports.export"),
  getReportExportAccess
);
export default router;
