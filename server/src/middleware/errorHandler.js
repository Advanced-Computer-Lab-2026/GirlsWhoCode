export function errorHandler(error, _req, res, _next) {
    console.error(error);

    const status = error.status || error.statusCode || 500;
    const code = error.code || 'INTERNAL_SERVER_ERROR';
    const message = error.message || 'An unexpected error occurred.';

    return res.status(status).json({
        error: {
            code,
            message,
            ...(error.errors ? { errors: error.errors } : {}),
        },
    });
}