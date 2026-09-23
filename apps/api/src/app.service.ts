import { Injectable } from '@nestjs/common';

// Shape of the payload returned by GET /health.
export interface HealthStatus {
  status: 'ok';
  service: 'eventra-api';
  timestamp: string;
}

// Service layer for the root controller. Kept intentionally tiny;
// real services are added per feature module in later phases.
@Injectable()
export class AppService {
  // Returns a small payload so uptime monitors and humans can verify
  // the API is running.
  getHealth(): HealthStatus {
    return {
      status: 'ok',
      service: 'eventra-api',
      timestamp: new Date().toISOString(),
    };
  }
}
