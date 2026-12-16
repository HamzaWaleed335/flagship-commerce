import { Router } from "express";
import { HealthController } from "./health.controller.js";
import { AppError } from "../../errors/app-error.js";

const router = Router();

const healthController = new HealthController();

router.get("/", healthController.checkHealth);
router.get("/client-error", () => {
  throw new AppError(
    400,
    "TEST_VALIDATION_ERROR",
    "This is a test error"
  );
});

router.get("/server-error", () => {
  throw new Error("Internal database connection details");
});

export default router;