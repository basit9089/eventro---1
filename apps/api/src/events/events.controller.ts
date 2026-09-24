import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { HostOnly } from '../auth/decorators/host-only.decorator';
import type { AuthenticatedUser } from '../auth/types';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventsService, type EventResponse } from './events.service';

/**
 * Event management endpoints.
 *
 * All routes are @HostOnly() — a USER receives 403. Ownership of the
 * specific event is enforced inside EventsService.loadOwnedEvent(),
 * which every management method calls first.
 */
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  // POST /events — Phase 13.
  @HostOnly()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEventDto,
  ): Promise<EventResponse> {
    return this.eventsService.create(user.id, dto);
  }

  // PATCH /events/:id — partial update.
  //
  // PATCH, not PUT: fields omitted from the body are left unchanged.
  // The DTO has no `status`, `hostId`, `code`, `id`, or timestamps —
  // those are either immutable or have their own endpoint.
  @HostOnly()
  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  update(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateEventDto,
  ): Promise<EventResponse> {
    return this.eventsService.update(id, user, dto);
  }

  // DELETE /events/:id
  //
  // 204 No Content. Hard delete for now; see EventsService.delete for
  // the flag that this must become a soft-cancel once tickets exist.
  @HostOnly()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.eventsService.delete(id, user);
  }

  // POST /events/:id/publish
  //
  // DRAFT -> PUBLISHED. Idempotent (already-published returns 200).
  // A CANCELLED event cannot be published.
  @HostOnly()
  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<EventResponse> {
    return this.eventsService.publish(id, user);
  }
}
