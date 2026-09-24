import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { HostOnly } from '../auth/decorators/host-only.decorator';
import type { AuthenticatedUser } from '../auth/types';
import { CreateEventDto } from './dto/create-event.dto';
import { EventsService, type EventResponse } from './events.service';

/**
 * Event endpoints.
 *
 * The controller is intentionally thin: it extracts the authenticated
 * user and delegates to EventsService. All business logic, and any
 * future event-ownership checks, live in the service so they are
 * reusable by other modules (host dashboard in Phase 58, admin
 * moderation in Phase 65).
 */
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  // POST /events
  //
  // @HostOnly() is shorthand for @Roles(HOST, ADMIN) from Phase 12.
  // A USER trying to create an event gets 403.
  //
  // The hostId is taken from the token (user.id). It is NOT read
  // from the request body. The DTO does not even have a `hostId`
  // field, and the global ValidationPipe rejects any request that
  // includes one.
  @HostOnly()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEventDto,
  ): Promise<EventResponse> {
    return this.eventsService.create(user.id, dto);
  }
}
