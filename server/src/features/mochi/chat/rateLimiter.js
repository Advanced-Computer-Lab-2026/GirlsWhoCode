import mongoose from 'mongoose';

const schema = new mongoose.Schema({
    _id: String, count: { type: Number, required: true }, expiresAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const Bucket = mongoose.model('MochiRateBucket', schema);

// Atomic per-user fixed window shared by all server processes. TTL is cleanup only.
export function createMochiRateLimiter({ model = Bucket, now = Date.now, limit = 12, windowMs = 60000 } = {}) {
    return async function rateLimit(req, res, next) {
        const time = now();
        const window = Math.floor(time / windowMs);
        const retryAfterSeconds = Math.max(1, Math.ceil(((window + 1) * windowMs - time) / 1000));
        try {
            await model.updateOne({ _id: `${req.user.id}:${window}`, count: { $lt: limit } }, {
                $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((window + 2) * windowMs) },
            }, { upsert: true });
            next();
        } catch (error) {
            if (error?.code !== 11000) return next(error);
            res.set('Retry-After', String(retryAfterSeconds));
            res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Please wait before sending more messages.', retryAfterSeconds } });
        }
    };
}
