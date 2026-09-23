import { Injectable } from '@nestjs/common';
import type { HealthStatus } from '@eventra/shared';

// Service layer for the root controller. Kept intentionally tiny;
// real services are added per feature module in later phases.
//
// HealthStatus is defined once in @eventra/shared and reused here,
// so the frontend and backend cannot drift apart on its shape.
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
