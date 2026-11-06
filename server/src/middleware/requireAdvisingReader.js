
import mongoose from "mongoose";
import { User } from "../models/User.js";

export function advisingReadDenial(user) {
  if (!user || user.accountStatus !== "ACTIVE") {
    return [
      401,
      "UNAUTHENTICATED",
      "Please sign in with an active account.",
    ];
  }

  // Both Advisors and Coordinators can read the directory.
  if (
    user.role !== "ADVISOR" &&
    user.role !== "COORDINATOR"
  ) {
    return [
      403,
      "FORBIDDEN",
      "Advisor or Coordinator access is required.",
    ];
  }

  // Active advising membership is required for Advisors only.
  if (
    user.role === "ADVISOR" &&
    user.advisorMembership?.isActive !== true
  ) {
    return [
      403,
      "ADVISING_MEMBERSHIP_INACTIVE",
      "Active advising membership is required.",
    ];
  }

  return null;
}

// Directory reads use this policy.
// Always reload the user from MongoDB.
export async function requireAdvisingReader(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");

    const id = req.session?.userId;

    const user = mongoose.isObjectIdOrHexString(id)
      ? await User.findById(id)
          .select(
            "_id fullName gucEmail role accountStatus advisorMembership"
          )
          .lean()
      : null;

    const denial = advisingReadDenial(user);

    if (denial) {
      return res.status(denial[0]).json({
        error: {
          code: denial[1],
          message: denial[2],
        },
      });
    }

    req.user = {
      id: String(user._id),
      fullName: user.fullName,
      gucEmail: user.gucEmail,
      actor:
        user.role === "COORDINATOR"
          ? "coordinator"
          : "advisor",
      advisorMembershipActive:
        user.role === "ADVISOR"
          ? user.advisorMembership?.isActive === true
          : false,
    };

    next();
  } catch (error) {
    next(error);
  }
}
