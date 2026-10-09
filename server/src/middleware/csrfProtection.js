import { randomBytes, timingSafeEqual } from 'node:crypto';

function csrfError(res) {
    return res.status(403).json({
        error: { code: 'CSRF_INVALID', message: 'This request could not be verified. Refresh the page and try again.' },
    });
}

function isAllowedOrigin(req) {
    const origin = req.get('origin');
    if (!origin) return false;

    let parsed;
    try {
        parsed = new URL(origin);
    } catch {
        return false;
    }

    const configuredOrigins = (process.env.CLIENT_ORIGINS ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);

    if (configuredOrigins.length > 0) {
        return configuredOrigins.includes(parsed.origin);
    }

    if (process.env.NODE_ENV !== 'production' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return true;
    }

    // In development, Vite proxies /api without changing the browser's Host.
    // Production deployments behind a reverse proxy should set CLIENT_ORIGINS.
    return parsed.host === req.get('host');
}

export function issueCsrfToken(req, res, next) {
    res.set('Cache-Control', 'no-store');
    req.session.csrfToken ??= randomBytes(32).toString('hex');
    req.session.save((error) => {
        if (error) return next(error);
        return res.json({ data: { csrfToken: req.session.csrfToken } });
    });
}

export function requireCsrfToken(req, res, next) {
    const expected = req.session?.csrfToken;
    const supplied = req.get('X-CSRF-Token');

    if (!isAllowedOrigin(req) || typeof expected !== 'string' || typeof supplied !== 'string') {
        return csrfError(res);
    }

    const expectedBytes = Buffer.from(expected);
    const suppliedBytes = Buffer.from(supplied);
    if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
        return csrfError(res);
    }

    return next();
}
