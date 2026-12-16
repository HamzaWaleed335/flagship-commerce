import { Router } from "express";

import { authenticate } from "../../middleware/jwt.middleware.js";
import { getAuthenticatedUser } from "./auth.controller.js";

const router = Router();

router.get("/me", authenticate, getAuthenticatedUser);

export default router;