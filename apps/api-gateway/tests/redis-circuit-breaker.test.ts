
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  RedisCircuitBreaker,
  RedisCircuitOpenError,
} from "../src/infra/redis/redis-circuit-breaker.js";

describe("RedisCircuitBreaker", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("should remain closed when operations succeed", async () => {
    const breaker = new RedisCircuitBreaker(3, 5000);

    await expect(
      breaker.execute(async () => "success"),
    ).resolves.toBe("success");

    expect(breaker.currentState).toBe("closed");
  });

  it("should open after three dependency failures", async () => {
    const breaker = new RedisCircuitBreaker(3, 5000);
    const fail = async () => {
      throw new Error("Redis unavailable");
    };

    for (let i = 0; i < 3; i++) {
      await expect(
        breaker.execute(fail),
      ).rejects.toThrow("Redis unavailable");
    }

    expect(breaker.currentState).toBe("open");

    await expect(
      breaker.execute(async () => "success"),
    ).rejects.toBeInstanceOf(RedisCircuitOpenError);
  });

  it("should not count unrelated errors as dependency failures", async () => {
    const breaker = new RedisCircuitBreaker(3, 5000);

    const fail = async () => {
      throw new Error("Application bug");
    };

    for (let i = 0; i < 3; i++) {
      await expect(
        breaker.execute(fail, () => false),
      ).rejects.toThrow("Application bug");
    }

    expect(breaker.currentState).toBe("closed");
  });

  it("should close after a successful half-open probe", async () => {
    vi.useFakeTimers();

    const breaker = new RedisCircuitBreaker(1, 5000);

    await expect(
      breaker.execute(async () => {
        throw new Error("Redis unavailable");
      }),
    ).rejects.toThrow();

    expect(breaker.currentState).toBe("open");

    await vi.advanceTimersByTimeAsync(5000);

    await expect(
      breaker.execute(async () => "recovered"),
    ).resolves.toBe("recovered");

    expect(breaker.currentState).toBe("closed");
  });

  it("should allow only one recovery probe at a time", async () => {
    vi.useFakeTimers();

    const breaker = new RedisCircuitBreaker(1, 5000);

    await expect(
      breaker.execute(async () => {
        throw new Error("Redis unavailable");
      }),
    ).rejects.toThrow();

    await vi.advanceTimersByTimeAsync(5000);

    let finishProbe!: (value: string) => void;

    const probe = breaker.execute(
      () =>
        new Promise<string>((resolve) => {
          finishProbe = resolve;
        }),
    );

    await expect(
      breaker.execute(async () => "another probe"),
    ).rejects.toBeInstanceOf(RedisCircuitOpenError);

    finishProbe("recovered");

    await expect(probe).resolves.toBe("recovered");
    expect(breaker.currentState).toBe("closed");
  });
});
