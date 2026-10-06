import { User } from "../models/User.js";

export const findAdvisorCandidateByEmail = async (gucEmail) => {
  const normalizedEmail = gucEmail.trim().toLowerCase();

  return User.findOne({
    normalizedEmail,
  }).select("_id fullName gucEmail role advisorMembership");
};

export const deactivateAdvisorByEmail = async (gucEmail) => {
  const normalizedEmail = gucEmail.trim().toLowerCase();

  return User.findOneAndUpdate(
    {
      normalizedEmail,
      role: "ADVISOR",
      "advisorMembership.isActive": true,
    },
    {
      $set: {
        "advisorMembership.isActive": false,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).select("_id fullName gucEmail role advisorMembership");
};