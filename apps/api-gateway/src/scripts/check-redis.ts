
import { redis } from "../infra/redis/redis.client.js";

async function checkRedis() {
  try {
    await redis.connect();

    const response = await redis.ping();

    if (response !== "PONG") {
      throw new Error("Unexpected Redis response");
    }

    console.log("Redis connection successful:", response);
  } catch (error) {
    console.error("Redis connection failed:", error);
    process.exitCode = 1;
  } finally {
    if (redis.status === "ready") {
      await redis.quit();
    } else {
      redis.disconnect();
    }
  }
}

await checkRedis();
