import {
  findAdvisorCandidateByEmail,
  deactivateAdvisorByEmail,
} from "../services/advisorService.js";

export const lookupAdvisor = async (req, res, next) => {
  try {
    const { gucEmail } = req.validated.query;

    const user = await findAdvisorCandidateByEmail(gucEmail);

    if (!user) {
      return res.status(404).json({
        error: {
          code: "USER_NOT_FOUND",
          message: "No user was found with this GUC email.",
        },
      });
    }

    return res.status(200).json({
      data: {
        gucEmail: user.gucEmail,
        fullName: user.fullName,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const removeAdvisor = async (req, res, next) => {
  try {
    const { gucEmail } = req.validated.body;

    const user = await findAdvisorCandidateByEmail(gucEmail);

    if (!user) {
      return res.status(404).json({
        error: {
          code: "USER_NOT_FOUND",
          message: "No user was found with this GUC email.",
        },
      });
    }

    if (user.role !== "ADVISOR") {
      return res.status(400).json({
        error: {
          code: "NOT_AN_ADVISOR",
          message: "The user with this GUC email is not an advisor.",
        },
      });
    }

    if (!user.advisorMembership?.isActive) {
      return res.status(409).json({
        error: {
          code: "ADVISOR_ALREADY_INACTIVE",
          message: "This advisor has already been removed from the advising system.",
        },
      });
    }

    const removedAdvisor = await deactivateAdvisorByEmail(gucEmail);

    return res.status(200).json({
      data: {
        gucEmail: removedAdvisor.gucEmail,
        fullName: removedAdvisor.fullName,
        isActive: removedAdvisor.advisorMembership.isActive,
      },
    });
  } catch (error) {
    next(error);
  }
};