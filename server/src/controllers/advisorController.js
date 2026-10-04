import { findAdvisorCandidateByEmail } from "../services/advisorService.js";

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
        gucEmail: user.email,
        fullName: user.fullName,
      },
    });
  } catch (error) {
    next(error);
  }
};