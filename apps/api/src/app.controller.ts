import { Controller, Get } from '@nestjs/common';
import type { HealthStatus } from '@eventra/shared';

import { AppService } from './app.service';
import { Public } from './auth/decorators/public.decorator';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  // GET /health
  //
  // @Public() because uptime monitors and load balancers cannot hold
  // a JWT. It exposes no user data, only a status string and a
  // timestamp.
  @Public()
  @Get('health')
  getHealth(): HealthStatus {
    return this.appService.getHealth();
  }
}
