import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { HostOnly } from '../auth/decorators/host-only.decorator';
import { OptionalAuth } from '../auth/decorators/optional-auth.decorator';
import type { AuthenticatedUser } from '../auth/types';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventsService, type EventResponse } from './events.service';

/**
 * Event endpoints.
 *
 * Management routes (`@HostOnly()`) require a HOST or ADMIN and
 * enforce ownership inside EventsService. Read routes
 * (`@OptionalAuth()`) work for anonymous visitors and behave
 * differently only for the owner and admins - the policy lives in
 * event-visibility.policy.ts.
 */
@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  // ---- Read -----------------------------------------------------------

  // GET /events/by-code/:code
  //
  // Declared before GET /events/:id. The two routes never actually
  // conflict (a single segment vs. two), but keeping the more
  // specific one first is a defensive convention.
  //
  // @OptionalAuth(): anonymous visitors see public events; the
  // owner/admin see their own drafts and private events.
  @OptionalAuth()
  @Get('by-code/:code')
  @HttpCode(HttpStatus.OK)
  findByCode(
    @Param('code') code: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<EventResponse> {
    return this.eventsService.findByCode(code, user);
  }

  // GET /events/:id
  @OptionalAuth()
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  findById(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
  ): Promise<EventResponse> {
    return this.eventsService.findById(id, user);
  }

  // ---- Manage ---------------------------------------------------------

  @HostOnly()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateEventDto,
  ): Promise<EventResponse> {
    return this.eventsService.create(user.id, dto);
  }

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

  @HostOnly()
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<void> {
    await this.eventsService.delete(id, user);
  }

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
