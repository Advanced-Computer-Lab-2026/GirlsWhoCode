import { User } from '../models/User.js';
import { Student } from '../models/Student.js';
import { normalizeProfilePhoto, picturePresets, readPictureCrop } from '../services/profilePicture.js';

export async function readProfilePicture(user, res) {
    res.set('Cache-Control', 'no-store');
    const account = await User.findById(user._id).select('profilePicture').lean();
    return { profilePicture: account?.profilePicture ?? null };
}

export const getMe = async (req, res, next) => {
    try {
        const user = req.user;
        if (!user) {
            return res.status(401).json({
                error: {
                    code: 'UNAUTHENTICATED',
                    message: 'User not found in session.',
                },
            });
        }

        const profile = {
            fullName: user.fullName,
            gucEmail: user.gucEmail,
            role: user.role,
            ...await readProfilePicture(user, res),
        };

        if (user.role === 'STUDENT') {
            const student = await Student.findOne({ userId: user._id })
                .populate('assignedAdvisorId', 'fullName gucEmail')
                .lean();

            if (student) {
                profile.studentId = String(student._id);
                profile.studentNumber = student.studentNumber;
                profile.studentType = student.studentType;
                profile.major = student.major;
                profile.currentSemester = student.currentSemester;
                profile.academicStanding = student.academicStanding;
                profile.scheduleStatus = student.workflowStatus;

                // Handle advisor population
                if (student.assignedAdvisorId) {
                    profile.assignedAdvisor = {
                        fullName: student.assignedAdvisorId.fullName,
                        gucEmail: student.assignedAdvisorId.gucEmail,
                    };
                } else {
                    profile.assignedAdvisor = null;
                }
            }
        }

        return res.json({
            data: profile,
        });
    } catch (error) {
        next(error);
    }
};

export function verifyPictureAccount(req, res, next) {
    const expectedAccount = req.get('X-Profile-Account');
    if (expectedAccount === undefined || expectedAccount === req.user.gucEmail) return next();
    return res.status(403).json({ error: { message: 'Your account changed. Reopen My Profile and try again.' } });
}

async function persistPicture(req, res, picture) {
    const update = picture === null
        ? { $unset: { profilePicture: '' } }
        : { $set: { profilePicture: picture } };
    const account = await User.findOneAndUpdate(
        { _id: req.user._id, accountStatus: 'ACTIVE' },
        update,
    ).select('_id').lean();
    if (!account) return res.status(403).json({ error: { message: 'This account cannot update its profile picture.' } });
    return res.set('Cache-Control', 'no-store').json({ data: { profilePicture: picture } });
}

export async function saveProfilePicture(req, res) {
    if (req.is('application/json')) {
        const { preset } = req.body ?? {};
        if (!picturePresets.includes(preset)) {
            return res.status(400).json({ error: { message: 'Choose an available avatar.' } });
        }
        return persistPicture(req, res, preset);
    }

    const mimeType = req.is('image/jpeg', 'image/png', 'image/webp');
    if (!mimeType) {
        return res.status(415).json({ error: { message: 'Choose a JPEG, PNG, or WebP image.' } });
    }
    const crop = readPictureCrop(req.query);
    if (!crop) return res.status(400).json({ error: { message: 'Adjust the photo crop and try again.' } });
    const picture = await normalizeProfilePhoto(req.body, mimeType, crop);
    if (!picture) {
        return res.status(422).json({ error: { message: 'This image could not be opened. Choose a still JPEG, PNG, or WebP image under 5 MB.' } });
    }
    return persistPicture(req, res, picture);
}

export function removeProfilePicture(req, res) {
    return persistPicture(req, res, null);
}
