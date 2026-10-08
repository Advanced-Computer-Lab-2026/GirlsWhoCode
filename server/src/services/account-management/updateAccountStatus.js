import { User } from '../../models/User.js';

export async function updateAccountStatus(userId, accountStatus) {
    const user = await User.findById(userId);

    if (!user) {
        return null;
    }

    user.accountStatus = accountStatus.toUpperCase();

    await user.save();

    return {
        id: String(user._id),
        fullName: user.fullName,
        gucEmail: user.gucEmail,
        role: user.role,
        accountStatus: user.accountStatus.toLowerCase(),
    };
}