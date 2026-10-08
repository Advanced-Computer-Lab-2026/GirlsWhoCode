import { getStudentWallet } from '../services/walletService.js';

export async function getMyWallet(req, res, next) {
  try {
    // Check that the logged-in user is a student
    if (req.user.role !== 'STUDENT') {
      return res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Student access is required.',
        },
      });
    }

    // Get the logged-in advising student's wallet
    const wallet = await getStudentWallet(
      req.user._id,
      req.validated.query,
    );

    if (!wallet) {
      return res.status(403).json({
        error: {
          code: 'NOT_ADVISING_STUDENT',
          message: 'Only advising students can view this wallet.',
        },
      });
    }

    return res.status(200).json({
      data: wallet,
    });
  } catch (error) {
    next(error);
  }
}