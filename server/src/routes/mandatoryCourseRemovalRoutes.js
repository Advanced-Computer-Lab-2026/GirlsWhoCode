
import { Router } from "express";

import {
  requireFeatureUser,
  requireFeatureActors,
} from "../middleware/requireFeatureUser.js";

import {
  listMandatoryCourseRemovalRequests,
  getMandatoryRemovalFilterOptions,
} from "../services/mandatoryCourseRemovalService.js";

import {
  decideMandatoryCourseRemoval,
} from "../services/mandatoryCourseRemovalDecisionService.js";

const router = Router();

router.get(
  "/filter-options",
  requireFeatureUser,
  requireFeatureActors("coordinator"),
  async (_req, res, next) => {
    try {
      const data = await getMandatoryRemovalFilterOptions();
      return res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  }
);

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

      const search = String(req.query.search ?? "").trim();
      const advisorId = String(req.query.advisorId ?? "").trim();
      const status = String(req.query.status ?? "").trim();
      const submittedDate = String(
        req.query.submittedDate ?? ""
      ).trim();

      const validStatuses = [
        "PENDING",
        "APPROVED",
        "REJECTED",
      ];

      const isValidDate = (value) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
          return false;
        }

        const date = new Date(`${value}T00:00:00Z`);

        return (
          !Number.isNaN(date.getTime()) &&
          date.toISOString().slice(0, 10) === value
        );
      };

      if (
        search.length > 200 ||
        (advisorId && !/^[a-f\d]{24}$/i.test(advisorId)) ||
        (status && !validStatuses.includes(status)) ||
        (submittedDate && !isValidDate(submittedDate))
      ) {
        return res.status(400).json({
          error: {
            code: "INVALID_FILTER",
            message: "Invalid search or filter criteria.",
          },
        });
      }

      const result =
        await listMandatoryCourseRemovalRequests({
          page,
          pageSize,
          search,
          advisorId,
          status,
          submittedDate,
        });

      return res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  }
);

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
