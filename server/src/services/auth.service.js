import { User } from '../models/User.js';

export const findUserByEmail = async (email) => {
    const normalizedEmail = email.trim().toLowerCase();
    return await User.findOne({ normalizedEmail });
};
