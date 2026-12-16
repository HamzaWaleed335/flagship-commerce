import type { Request, Response } from "express";
import { HealthService } from "./health.service.js";

const healthService = new HealthService();

export class HealthController {
  checkHealth(_req: Request, res: Response) {
    const result = healthService.checkHealth();

    res.status(200).json(result);
  }
}