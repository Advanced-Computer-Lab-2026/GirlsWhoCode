import { User } from '../models/User.js';
import { Student } from '../models/Student.js';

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
