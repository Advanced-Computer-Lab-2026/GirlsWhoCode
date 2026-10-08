import { isAuthenticated } from './isAuthenticated.js';

/**
 * Middleware to restrict access to users with the ADMINISTRATOR role.
 * Assumes isAuthenticated has already been called and req.user is populated.
 */
export async function requireAdministrator(req, res, next) {
    try {
        if (!req.user) {
            return res.status(401).json({
                error: {
                    code: 'UNAUTHENTICATED',
                    message: 'Authentication required to access this resource.',
                },
            });
        }

        if (req.user.role !== 'ADMINISTRATOR') {
            return res.status(403).json({
                error: {
                    code: 'FORBIDDEN',
                    message: 'Administrator privileges are required to access this resource.',
                },
            });
        }

        next();
    } catch (error) {
        next(error);
    }
}
