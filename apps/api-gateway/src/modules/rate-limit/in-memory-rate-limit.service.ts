
export interface InMemoryRateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  estimatedCount: number;
  retryAfterMs: number;
}

interface BucketState {
  bucket: number;
  currentCount: number;
  previousCount: number;
  lastAccessedAt: number;
}

export class InMemoryRateLimitService {
  private readonly buckets = new Map<string, BucketState>();
  private operations = 0;

  private readonly maxKeys = 50_000;

  consume(options: {
    tenantId: string;
    policy: string;
    limit: number;
    windowMs: number;
  }): InMemoryRateLimitResult {
    const { tenantId, policy, limit, windowMs } = options;

    const nowMs = Date.now();
    const bucket = Math.floor(nowMs / windowMs);
    const key = `${policy}:${tenantId}`;

    let state = this.buckets.get(key);

    if (!state) {
      if (this.buckets.size >= this.maxKeys) {
        this.removeExpired(nowMs, windowMs);
      }

      if (this.buckets.size >= this.maxKeys) {
        throw new Error("In-memory rate-limit capacity exhausted");
      }

      state = {
        bucket,
        currentCount: 0,
        previousCount: 0,
        lastAccessedAt: nowMs,
      };

      this.buckets.set(key, state);
    }

    if (bucket > state.bucket) {
      state.previousCount =
        bucket === state.bucket + 1 ? state.currentCount : 0;

      state.currentCount = 0;
      state.bucket = bucket;
    }

    state.currentCount++;
    state.lastAccessedAt = nowMs;

    const elapsedMs = nowMs % windowMs;
    const previousWeight = (windowMs - elapsedMs) / windowMs;

    const estimatedCount =
      state.currentCount + state.previousCount * previousWeight;

    this.operations++;

    if (this.operations % 1000 === 0) {
      this.removeExpired(nowMs, windowMs);
    }

    return {
      allowed: estimatedCount <= limit,
      limit,
      remaining: Math.max(0, Math.floor(limit - estimatedCount)),
      estimatedCount,
      retryAfterMs:
        estimatedCount <= limit
          ? 0
          : windowMs - elapsedMs,
    };
  }

  private removeExpired(nowMs: number, windowMs: number): void {
    for (const [key, state] of this.buckets) {
      if (nowMs - state.lastAccessedAt > windowMs * 2) {
        this.buckets.delete(key);
      }
    }
  }
}

export const inMemoryRateLimitService =
  new InMemoryRateLimitService();
