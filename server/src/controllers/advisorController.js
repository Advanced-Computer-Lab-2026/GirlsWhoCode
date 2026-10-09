import {
  findAdvisorCandidateByEmail,
  activateAdvisorByEmail,
  deactivateAdvisorByEmail,
  notifyAdvisorAdded,
  notifyAdvisorRemoved,
} from '../services/advisorService.js';

export const lookupAdvisor = async (req, res, next) => {
  try {
    const { gucEmail } = req.validated.query;

    const user = await findAdvisorCandidateByEmail(gucEmail);

    if (!user) {
      return res.status(404).json({
        error: {
          code: 'USER_NOT_FOUND',
          message: 'No user was found with this GUC email.',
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

export const addAdvisor = async (req, res, next) => {
  try {
    const { gucEmail } = req.validated.body;

    const user = await findAdvisorCandidateByEmail(gucEmail);

    if (!user) {
      return res.status(404).json({
        error: {
          code: 'USER_NOT_FOUND',
          message: 'No user was found with this GUC email.',
        },
      });
    }

    if (user.role !== 'ADVISOR') {
      return res.status(400).json({
        error: {
          code: 'NOT_AN_ADVISOR',
          message: 'This user is not an advisor.',
        },
      });
    }

    if (user.advisorMembership?.isActive) {
      return res.status(409).json({
        error: {
          code: 'ADVISOR_ALREADY_ACTIVE',
          message: 'This advisor is already active in the advising system.',
        },
      });
    }

    const addedAdvisor = await activateAdvisorByEmail(gucEmail);

    if (!addedAdvisor) {
      return res.status(409).json({
        error: {
          code: 'ADVISOR_ALREADY_ACTIVE',
          message: 'This advisor is already active in the advising system.',
        },
      });
    }

   try {
  await notifyAdvisorAdded(addedAdvisor);
  console.log("Advisor addition email sent to:", addedAdvisor.gucEmail);
} catch (emailError) {
  console.error("Failed to send advisor addition email:", emailError);
}

    return res.status(200).json({
      data: {
        gucEmail: addedAdvisor.gucEmail,
        fullName: addedAdvisor.fullName,
        isActive: addedAdvisor.advisorMembership.isActive,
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
          code: 'USER_NOT_FOUND',
          message: 'No user was found with this GUC email.',
        },
      });
    }

    if (user.role !== 'ADVISOR') {
      return res.status(400).json({
        error: {
          code: 'NOT_AN_ADVISOR',
          message: 'This user is not an advisor.',
        },
      });
    }

    if (!user.advisorMembership?.isActive) {
      return res.status(409).json({
        error: {
          code: 'ADVISOR_ALREADY_INACTIVE',
          message: 'This advisor has already been removed from the advising system.',
        },
      });
    }

    const removedAdvisor = await deactivateAdvisorByEmail(gucEmail);

    if (!removedAdvisor) {
      return res.status(409).json({
        error: {
          code: 'ADVISOR_ALREADY_INACTIVE',
          message: 'This advisor has already been removed from the advising system.',
        },
      });
    }

    try {
  await notifyAdvisorRemoved(removedAdvisor);
  console.log("Advisor removal email sent to:", removedAdvisor.gucEmail);
} catch (emailError) {
  console.error("Failed to send advisor removal email:", emailError);
}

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