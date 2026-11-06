

import { Router } from "express";

import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import {
  listMandatoryCourseRemovalRequests,
} from "../services/mandatoryCourseRemovalService.js";

import {
  decideMandatoryCourseRemoval,
} from "../services/mandatoryCourseRemovalDecisionService.js";

const router = Router();

// Requirement 65: List mandatory-course removal requests.
router.get(
  "/",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  async (req, res, next) => {
    try {
      const page = Number(req.query.page ?? 1);
      const pageSize = Number(req.query.pageSize ?? 20);

      if (
        !Number.isSafeInteger(page) ||
        page < 1 ||
        !Number.isSafeInteger(pageSize) ||
        pageSize < 1 ||
        pageSize > 100 ||
        !Number.isSafeInteger((page - 1) * pageSize)
      ) {
        return res.status(400).json({
          error: {
            code: "INVALID_PAGINATION",
            message: "Invalid page or page size.",
          },
        });
      }

      const result =
        await listMandatoryCourseRemovalRequests({
          page,
          pageSize,
        });

      return res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

// Requirement 69: Approve or reject with a response note.
router.patch(
  "/:requestId/decision",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  async (req, res, next) => {
    try {
      const { decision, responseNote } = req.body ?? {};

      const result = await decideMandatoryCourseRemoval({
        requestId: req.params.requestId,
        decision,
        responseNote,
        coordinatorId: req.user.id,
      });

      return res.status(200).json({
        message:
          decision === "APPROVED"
            ? "Removal request approved successfully."
            : "Removal request rejected successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
