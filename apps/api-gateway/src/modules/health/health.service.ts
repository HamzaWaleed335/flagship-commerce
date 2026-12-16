export class HealthService {
  checkHealth() {
    return {
      status: "healthy",
      service: "api-gateway",
      timestamp: new Date().toISOString()
    };
  }
}