
import { Router } from "express";
import { isAuthenticated } from "../middleware/isAuthenticated.js";
import {
  getCourseFilterOptions,
} from "../controllers/courseFilterController.js";

const router = Router();

router.get(
  "/",
  isAuthenticated,
  getCourseFilterOptions
);

export default router;
