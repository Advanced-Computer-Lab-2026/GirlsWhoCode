import { User } from '../models/User.js';

import {
  sendAdvisorAddedEmail,
  sendAdvisorRemovedEmail,
} from './mailer.service.js';

export const findAdvisorCandidateByEmail = async (gucEmail) => {
  const normalizedEmail = gucEmail.trim().toLowerCase();

  return User.findOne({
    normalizedEmail,
  }).select('_id fullName gucEmail role advisorMembership');
};

export const activateAdvisorByEmail = async (gucEmail) => {
  const normalizedEmail = gucEmail.trim().toLowerCase();

  return User.findOneAndUpdate(
    {
      normalizedEmail,
      role: 'ADVISOR',
      'advisorMembership.isActive': false,
    },
    {
      $set: {
        'advisorMembership.isActive': true,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).select('_id fullName gucEmail role advisorMembership');
};

export const deactivateAdvisorByEmail = async (gucEmail) => {
  const normalizedEmail = gucEmail.trim().toLowerCase();

  return User.findOneAndUpdate(
    {
      normalizedEmail,
      role: 'ADVISOR',
      'advisorMembership.isActive': true,
    },
    {
      $set: {
        'advisorMembership.isActive': false,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  ).select('_id fullName gucEmail role advisorMembership');
};

export const notifyAdvisorAdded = async (advisor) => {
  return sendAdvisorAddedEmail(advisor);
};

export const notifyAdvisorRemoved = async (advisor) => {
  return sendAdvisorRemovedEmail(advisor);
};