
export function isRedisUnavailableError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const errorCode = (error as NodeJS.ErrnoException).code;

  const connectionErrorCodes = [
    "ECONNREFUSED",
    "ECONNRESET",
    "ETIMEDOUT",
    "EPIPE",
    "NR_CLOSED",
  ];

  if (errorCode && connectionErrorCodes.includes(errorCode)) {
    return true;
  }

  if (
    error.name === "CommandTimeoutError" ||
    error.message.includes("Command timed out")
  ) {
    return true;
  }

  return [
    "Connection is closed",
    "Stream isn't writeable",
    "Reached the max retries per request limit",
    "enableOfflineQueue options is false",
  ].some((message) => error.message.includes(message));
}
