import type { Request, Response } from "express";

export function getAuthenticatedUser(
  req: Request,
  res: Response
): void {
  res.status(200).json({
    success: true,
    user: req.user
  });
}