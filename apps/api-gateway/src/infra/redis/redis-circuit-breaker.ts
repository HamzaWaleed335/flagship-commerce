
export class RedisCircuitOpenError extends Error {
  constructor() {
    super("Redis circuit breaker is open");
    this.name = "RedisCircuitOpenError";
  }
}

type CircuitState = "closed" | "open" | "half-open";

export class RedisCircuitBreaker {
  private state: CircuitState = "closed";
  private failureCount = 0;
  private openedAt = 0;
  private probeInProgress = false;

  constructor(
    private readonly failureThreshold = 3,
    private readonly resetTimeoutMs = 5000,
  ) {}

  get currentState(): CircuitState {
    return this.state;
  }

 
  async execute<T>(
    operation: () => Promise<T>,
    isDependencyFailure: (error: unknown) => boolean = () => true,
  ): Promise<T> {
    if (this.state === "open") {
      if (Date.now() - this.openedAt < this.resetTimeoutMs) {
        throw new RedisCircuitOpenError();
      }

      this.state = "half-open";
    }

    if (this.state === "half-open") {
      if (this.probeInProgress) {
        throw new RedisCircuitOpenError();
      }

      this.probeInProgress = true;
    }

    try {
      const result = await operation();

      this.failureCount = 0;
      this.state = "closed";
      this.probeInProgress = false;

      return result;
    } catch (error) {
      this.probeInProgress = false;

      if (isDependencyFailure(error)) {
        this.failureCount++;

        if (
          this.state === "half-open" ||
          this.failureCount >= this.failureThreshold
        ) {
          this.state = "open";
          this.openedAt = Date.now();
        }
      }

      throw error;
    }
  }

}

export const redisCircuitBreaker = new RedisCircuitBreaker(3, 5000);
