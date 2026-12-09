// Token bucket per socket and event class. Pure; time is injectable.
export const DEFAULT_LIMITS = Object.freeze({
    move: { capacity: 12, refillPerSecond: 8 },
    action: { capacity: 8, refillPerSecond: 1 },
    safety: { capacity: 4, refillPerSecond: 0.2 },
});

export function createRateLimiter(limits = DEFAULT_LIMITS, now = () => Date.now()) {
    const buckets = new Map();
    return {
        take(kind) {
            const limit = limits[kind];
            const t = now();
            const bucket = buckets.get(kind) ?? { tokens: limit.capacity, at: t };
            bucket.tokens = Math.min(limit.capacity, bucket.tokens + ((t - bucket.at) / 1000) * limit.refillPerSecond);
            bucket.at = t;
            buckets.set(kind, bucket);
            if (bucket.tokens < 1) return false;
            bucket.tokens -= 1;
            return true;
        },
    };
}
