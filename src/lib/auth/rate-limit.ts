export interface RateLimitOptions {
  maxAttempts: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface BucketEntry {
  timestamps: number[];
}

const DEFAULT_LOGIN_LIMIT: RateLimitOptions = {
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
};

const globalStore = globalThis as unknown as {
  rateLimitStore?: Map<string, BucketEntry>;
};

const store = globalStore.rateLimitStore ?? new Map<string, BucketEntry>();
if (process.env.NODE_ENV !== "production") {
  globalStore.rateLimitStore = store;
}

function pruneTimestamps(timestamps: number[], now: number, windowMs: number): number[] {
  const cutoff = now - windowMs;
  return timestamps.filter((ts) => ts > cutoff);
}

/** Inspect current rate-limit status without consuming an attempt. */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions = DEFAULT_LOGIN_LIMIT,
  now: number = Date.now()
): RateLimitResult {
  const existing = store.get(key);
  const valid = existing ? pruneTimestamps(existing.timestamps, now, options.windowMs) : [];

  if (existing && valid.length === 0) {
    store.delete(key);
  } else if (existing) {
    existing.timestamps = valid;
  }

  if (valid.length >= options.maxAttempts) {
    const oldest = valid[0] ?? now;
    const retryAfterMs = Math.max(0, oldest + options.windowMs - now);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  return {
    allowed: true,
    remaining: options.maxAttempts - valid.length,
    retryAfterSeconds: 0,
  };
}

/** Consume one attempt in the sliding window and return updated status. */
export function consumeRateLimit(
  key: string,
  options: RateLimitOptions = DEFAULT_LOGIN_LIMIT,
  now: number = Date.now()
): RateLimitResult {
  const status = checkRateLimit(key, options, now);
  if (!status.allowed) {
    return status;
  }

  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = [...pruneTimestamps(entry.timestamps, now, options.windowMs), now];
  store.set(key, entry);

  return {
    allowed: true,
    remaining: Math.max(0, options.maxAttempts - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/** Clear recorded attempts for a key (e.g. on successful login). */
export function resetRateLimit(key: string): void {
  store.delete(key);
}
