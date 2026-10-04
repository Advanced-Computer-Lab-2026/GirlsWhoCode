import { User } from "../models/User.js";

export const findAdvisorCandidateByEmail = async (gucEmail) => {
  const normalizedEmail = gucEmail.trim().toLowerCase();

  return User.findOne({
    normalizedEmail,
  }).select("_id fullName email role advisorMembership");
};