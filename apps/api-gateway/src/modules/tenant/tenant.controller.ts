
import type { Request, Response } from "express";

export function getTenantContext(
  req: Request,
  res: Response
): void {
  res.status(200).json({
    success: true,
    tenant: req.tenant
  });
}
export function getReportExportAccess(
  req: Request,
  res: Response
): void {
  res.status(200).json({
    success: true,
    message: "Report export access granted",
    tenantId: req.tenant?.tenantId,
    userId: req.user?.userId
  });
}