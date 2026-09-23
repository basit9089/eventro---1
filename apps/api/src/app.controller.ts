import { Controller, Get } from '@nestjs/common';
import type { HealthStatus } from '@eventra/shared';

import { AppService } from './app.service';

// Root controller. `@Controller()` with no argument means routes are
// mounted at the server root (/health, not /api/health).
@Controller()
export class AppController {
  // NestJS injects the AppService automatically (dependency injection).
  constructor(private readonly appService: AppService) {}

  // GET /health -> used by uptime checks and Phase 69b monitoring.
  @Get('health')
  getHealth(): HealthStatus {
    return this.appService.getHealth();
  }
}
