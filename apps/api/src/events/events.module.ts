import { Module } from '@nestjs/common';

import { EventsController } from './events.controller';
import { EventsService } from './events.service';

/**
 * Events feature module.
 *
 * Guards (JwtAuthGuard, RolesGuard) are registered globally in
 * AppModule, so no @UseGuards() is needed here. The @HostOnly()
 * decorator on the create route is the only access-control code in
 * this module.
 *
 * EventsService is exported so later feature modules (host dashboard,
 * admin moderation) can reuse the same ownership and response logic
 * without duplicating it.
 */
@Module({
  controllers: [EventsController],
  providers: [EventsService],
  exports: [EventsService],
})
export class EventsModule {}
