export function validateRequest(schema) {
    return (req, res, next) => {
        const result = schema.safeParse({
            params: req.params ?? {},
            query: req.query ?? {},
            body: req.body ?? {},
        });

        if (!result.success) {
            return res.status(400).json({
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Check the submitted fields.',
                    details: result.error.issues.map((issue) => ({
                        field: issue.path.join('.'),
                        message: issue.message,
                    })),
                },
            });
        }

        req.validated = result.data;
        next();
    };
}