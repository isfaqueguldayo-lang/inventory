/**
 * Tiny in-memory fixed-window rate limiter.
 *
 * NOTE: state lives in one server instance. On Vercel/serverless each
 * instance has its own memory, so this only slows down casual brute force.
 * For real protection swap the Map for Upstash Redis (@upstash/ratelimit).
 */
type Bucket = { count: number; resetAt: number };

const store = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number) {
    const now = Date.now();

    if (store.size > 5000) {
        for (const [k, b] of store) if (b.resetAt <= now) store.delete(k);
    }

    const bucket = store.get(key);
    if (!bucket || bucket.resetAt <= now) {
        store.set(key, { count: 1, resetAt: now + windowMs });
        return { ok: true, retryAfterSec: 0 };
    }

    bucket.count += 1;
    if (bucket.count > limit) {
        return { ok: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
    }
    return { ok: true, retryAfterSec: 0 };
}

export function clearRateLimit(key: string) {
    store.delete(key);
}
