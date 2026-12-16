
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
