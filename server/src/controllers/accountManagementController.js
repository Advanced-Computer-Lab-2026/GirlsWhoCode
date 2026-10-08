import { updateAccountStatus } from '../services/account-management/updateAccountStatus.js';

export async function updateUserAccountStatus(req, res, next) {
    try {
        const { userId } = req.validated.params;
        const { accountStatus } = req.validated.body;

        const updatedUser = await updateAccountStatus(userId, accountStatus);

        if (!updatedUser) {
            return res.status(404).json({
                error: {
                    code: 'USER_NOT_FOUND',
                    message: 'User not found.',
                },
            });
        }

        return res.status(200).json({
            data: updatedUser,
        });
    } catch (error) {
        next(error);
    }
}