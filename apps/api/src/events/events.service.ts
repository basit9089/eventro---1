import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  EventStatus,
  EventVisibility,
  Prisma,
  UserRole,
  type UserRole as UserRoleType,
} from '@prisma/client';

import type { AuthenticatedUser } from '../auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { canViewEvent } from './event-visibility.policy';
import type { CreateEventDto } from './dto/create-event.dto';
import type { UpdateEventDto } from './dto/update-event.dto';
import { generateEventCode } from './event-code.generator';

const MAX_CODE_ATTEMPTS = 5;

export interface EventHostSummary {
  id: string;
  role: UserRoleType;
}

export interface EventCategorySummary {
  id: string;
  name: string;
  slug: string;
}

/**
 * What the authenticated caller can do with this event, embedded in
 * every EventResponse.
 *
 * Why this lives on the response and not a separate endpoint:
 *   The frontend needs to decide what buttons to render *while* it
 *   renders the event. A separate "GET /events/:id/permissions"
 *   call would force two round-trips and would race against the
 *   event data (a role change between the two calls would leave the
 *   UI inconsistent). One payload, one decision.
 *
 * Why three fields and not one:
 *   `canManage` alone is enough for the common case ("show Edit?"),
 *   but `isOwner` vs `isAdmin` drives genuinely different UI: an
 *   owner sees "edit your event", an admin sees "you are viewing
 *   this as an admin". Both distinctions are cheap to compute and
 *   the frontend cannot recover them from `canManage` alone.
 *
 * Not included here, but planned for later phases:
 *   - `saved` (Phase 50), `interested` (Phase 51) - need their own
 *     tables.
 *   - `attended` (Phase 42+) - needs tickets.
 */
export interface EventViewerContext {
  isOwner: boolean;
  isAdmin: boolean;
  canManage: boolean;
}

export interface EventResponse {
  id: string;
  code: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  tags: string[];
  startAt: Date;
  endAt: Date;
  timezone: string;
  venueName: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  visibility: EventVisibility;
  status: EventStatus;
  minimumAge: number | null;
  rules: string | null;
  host: EventHostSummary;
  category: EventCategorySummary;

  // Null until the event is published. See the schema comment.
  publishedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;

  // Relationship between the caller and this event. All false when
  // the caller is anonymous.
  viewer: EventViewerContext;
}

type EventWithRelations = Prisma.EventGetPayload<{
  include: {
    host: { select: { id: true; role: true } };
    category: { select: { id: true; name: true; slug: true } };
  };
}>;

const EVENT_INCLUDE = {
  host: { select: { id: true, role: true } },
  category: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.EventInclude;

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // -------------------------------------------------------------------------
  // Create (Phase 13, updated in Phase 14 to check endAt > startAt here)
  // -------------------------------------------------------------------------

  async create(hostId: string, dto: CreateEventDto): Promise<EventResponse> {
    await this.assertCategoryExists(dto.categoryId);

    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);

    // Cross-field check now lives here (was @IsAfter on the DTO in
    // Phase 13). Same check is reused by update(), where a partial
    // patch must be merged with the existing row before comparing.
    this.assertEndAfterStart(startAt, endAt);

    const tags = this.normalizeTags(dto.tags);

    const data: Omit<Prisma.EventUncheckedCreateInput, 'code'> = {
      hostId,
      categoryId: dto.categoryId,
      title: dto.title,
      description: dto.description,
      coverImageUrl: dto.coverImageUrl ?? null,
      tags,
      startAt,
      endAt,
      timezone: dto.timezone,
      venueName: dto.venueName ?? null,
      address: dto.address ?? null,
      latitude: dto.latitude ?? null,
      longitude: dto.longitude ?? null,
      visibility: dto.visibility ?? EventVisibility.PUBLIC,
      minimumAge: dto.minimumAge ?? null,
      rules: dto.rules ?? null,
    };

    return this.createWithUniqueCode(data);
  }

  // -------------------------------------------------------------------------
  // Update
  // -------------------------------------------------------------------------

  /**
   * Apply a partial update to an event owned by the caller.
   *
   * Only fields present on the DTO are touched. This is a PATCH, not
   * a PUT: omitting a field leaves the existing value alone.
   *
   * The cross-field `endAt > startAt` check runs against the *merged*
   * values, so a client can move only the end time forward without
   * having to send the unchanged start time alongside it.
   */
  async update(
    eventId: string,
    user: AuthenticatedUser,
    dto: UpdateEventDto,
  ): Promise<EventResponse> {
    const existing = await this.loadOwnedEvent(eventId, user);

    // Validate a category change before touching the row, so a bad
    // id produces a clean 400 instead of a Prisma FK error.
    if (dto.categoryId !== undefined) {
      await this.assertCategoryExists(dto.categoryId);
    }

    // Merge-and-check dates.
    const effectiveStartAt = dto.startAt
      ? new Date(dto.startAt)
      : existing.startAt;
    const effectiveEndAt = dto.endAt ? new Date(dto.endAt) : existing.endAt;
    this.assertEndAfterStart(effectiveStartAt, effectiveEndAt);

    // Build the patch object. Only keys explicitly present on the DTO
    // are set, so undefined fields are left untouched in the DB.
    // The `if (x !== undefined)` pattern is explicit and greppable.
    const data: Prisma.EventUpdateInput = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.startAt !== undefined) data.startAt = new Date(dto.startAt);
    if (dto.endAt !== undefined) data.endAt = new Date(dto.endAt);
    if (dto.timezone !== undefined) data.timezone = dto.timezone;
    if (dto.coverImageUrl !== undefined) data.coverImageUrl = dto.coverImageUrl;
    if (dto.tags !== undefined) data.tags = this.normalizeTags(dto.tags);
    if (dto.venueName !== undefined) data.venueName = dto.venueName;
    if (dto.address !== undefined) data.address = dto.address;
    if (dto.latitude !== undefined) data.latitude = dto.latitude;
    if (dto.longitude !== undefined) data.longitude = dto.longitude;
    if (dto.visibility !== undefined) data.visibility = dto.visibility;
    if (dto.minimumAge !== undefined) data.minimumAge = dto.minimumAge;
    if (dto.rules !== undefined) data.rules = dto.rules;
    if (dto.categoryId !== undefined) {
      // Relation field uses the `connect` form, not a raw id.
      data.category = { connect: { id: dto.categoryId } };
    }

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      data,
      include: EVENT_INCLUDE,
    });

    this.logger.log(`Event ${eventId} updated by user ${user.id}.`);
    return this.toResponse(updated, this.viewerForOwnerOrAdmin(updated, user));
  }

  // -------------------------------------------------------------------------
  // Delete
  // -------------------------------------------------------------------------

  /**
   * Delete an owned event.
   *
   * Hard delete. This is correct for the current system state because
   * no tickets, orders, or payments exist yet — nothing references an
   * event, so removing the row cannot orphan anything.
   *
   * Once Phase 33 (Ticket types) and Phase 35 (Orders) land, this must
   * change: a published event with sold tickets cannot be hard-deleted
   * without stranding buyers. The correct answer at that point is a
   * soft-cancel (`status = CANCELLED`) with refund handling per §27.
   * The `EventStatus.CANCELLED` value already exists for this reason;
   * it is deliberately unused in this phase.
   *
   * Flagged for the phase that introduces ticket types.
   */
  async delete(eventId: string, user: AuthenticatedUser): Promise<void> {
    await this.loadOwnedEvent(eventId, user);
    await this.prisma.event.delete({ where: { id: eventId } });
    this.logger.log(`Event ${eventId} deleted by user ${user.id}.`);
  }

  // -------------------------------------------------------------------------
  // Publish
  // -------------------------------------------------------------------------

  /**
   * Transition a DRAFT event to PUBLISHED.
   *
   * Idempotent: calling it on an already-PUBLISHED event returns the
   * current state with 200 instead of an error. A retried request
   * (flaky network, double-clicked button) should never fail.
   *
   * Publishing has its own validation rules that do NOT apply to a
   * draft:
   *   - startAt must be in the future (a draft can legitimately have
   *     a past start time while being prepared).
   *
   * A CANCELLED event cannot be published — that transition is not
   * meaningful and would require an "un-cancel" flow with its own
   * product decisions.
   */
  async publish(
    eventId: string,
    user: AuthenticatedUser,
  ): Promise<EventResponse> {
    const existing = await this.loadOwnedEvent(eventId, user);

    if (existing.status === EventStatus.PUBLISHED) {
      // Idempotent: already in the desired state.
      return this.toResponse(
        existing,
        this.viewerForOwnerOrAdmin(existing, user),
      );
    }

    if (existing.status === EventStatus.CANCELLED) {
      throw new ConflictException('A cancelled event cannot be published.');
    }

    if (existing.startAt <= new Date()) {
      throw new BadRequestException(
        'Cannot publish an event whose start time is in the past.',
      );
    }

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      // Note: `publishedAt` is set here and ONLY here. An idempotent
      // call on an already-PUBLISHED event returns early above, so this
      // line executes exactly once per event lifetime.
      data: {
        status: EventStatus.PUBLISHED,
        publishedAt: new Date(),
      },
      include: EVENT_INCLUDE,
    });

    this.logger.log(`Event ${eventId} published by user ${user.id}.`);
    return this.toResponse(updated, this.viewerForOwnerOrAdmin(updated, user));
  }

  // -------------------------------------------------------------------------
  // Read (Phase 15)
  // -------------------------------------------------------------------------

  /**
   * Load an event by id, subject to the read-visibility policy.
   *
   * `viewer` is optional: anonymous visitors may call this, in which
   * case only events visible to the world are returned.
   *
   * On denial, returns the same 404 as a missing event so the
   * existence of a private or draft event is not revealed to a
   * non-owner. This is different from Phase 14's management routes,
   * where a wrong-owner attempt returns 403 - see the phase
   * explanation for why.
   */
  async findById(
    id: string,
    viewer?: AuthenticatedUser,
  ): Promise<EventResponse> {
    return this.findVisibleEvent({ id }, viewer);
  }

  /**
   * Load an event by its 5-digit code, subject to the same policy.
   *
   * Codes are the primary way unlisted events are shared (§14). A
   * caller who has the code has already been given access by the
   * host; the policy check here is what makes that meaningful.
   */
  async findByCode(
    code: string,
    viewer?: AuthenticatedUser,
  ): Promise<EventResponse> {
    return this.findVisibleEvent({ code }, viewer);
  }

  /**
   * Shared loader for the two read endpoints. Takes a Prisma
   * unique-where input so both callers supply their own lookup key
   * and share the visibility check, the 404-on-miss, the 404-on-
   * deny, and the response mapping.
   */
  private async findVisibleEvent(
    where: Prisma.EventWhereUniqueInput,
    viewer: AuthenticatedUser | undefined,
  ): Promise<EventResponse> {
    const event = await this.prisma.event.findUnique({
      where,
      include: EVENT_INCLUDE,
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!canViewEvent(event, viewer)) {
      // Same 404 as a missing event, deliberately. The caller learns
      // nothing about whether the event exists.
      throw new NotFoundException('Event not found.');
    }

    return this.toResponse(event, this.viewerContextFor(event, viewer));
  }

  /**
   * Build the viewer context for a read request.
   *
   * Unlike viewerForOwnerOrAdmin(), the caller may be anonymous here
   * and there is no prior guarantee of access. All three fields are
   * derived from the same rules used by canViewEvent() - which the
   * caller already passed, so at least one of the following holds:
   *   - the event is publicly visible (viewer gets no special rights),
   *   - the viewer is the owner, or
   *   - the viewer is an admin.
   */
  private viewerContextFor(
    event: { hostId: string },
    viewer: AuthenticatedUser | undefined,
  ): EventViewerContext {
    if (!viewer) {
      return { isOwner: false, isAdmin: false, canManage: false };
    }
    const isOwner = event.hostId === viewer.id;
    const isAdmin = viewer.role === UserRole.ADMIN;
    return { isOwner, isAdmin, canManage: isOwner || isAdmin };
  }

  // -------------------------------------------------------------------------
  // Ownership
  // -------------------------------------------------------------------------

  /**
   * Load an event and verify the caller may manage it.
   *
   * The single source of truth for "who can edit/delete/publish this
   * event?". Every management method calls this first, so the rule is
   * defined exactly once.
   *
   * Rules:
   *   - Missing event              -> 404
   *   - Caller is not the host,
   *     and not an ADMIN           -> 403
   *   - Otherwise                  -> return the row
   *
   * Admin bypass is present from the start because §26 requires
   * admins to moderate events. Enforcing it here — rather than in a
   * separate admin endpoint — means the moderation path and the
   * normal path share the exact same code and cannot drift.
   *
   * Why 404 vs 403 and not always 404:
   *   Always-404 hides existence, but the trade-off is that a user
   *   who owns an event and mistypes its id in their own admin tool
   *   sees "not found" and has to guess. Event ids are UUIDs, so
   *   enumeration is infeasible; the 404/403 distinction is a small
   *   UX win at no security cost.
   */
  private async loadOwnedEvent(
    eventId: string,
    user: AuthenticatedUser,
  ): Promise<EventWithRelations> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: EVENT_INCLUDE,
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    const isOwner = event.hostId === user.id;
    const isAdmin = user.role === UserRole.ADMIN;
    if (!isOwner && !isAdmin) {
      // Log the user id and the event id, not the email (§42).
      this.logger.warn(
        `User ${user.id} attempted to manage event ${eventId} owned by another host.`,
      );
      throw new ForbiddenException(
        'You do not have permission to manage this event.',
      );
    }

    return event;
  }

  /**
   * Build the viewer context for an event the caller is managing.
   *
   * For a management flow, the caller has already passed
   * loadOwnedEvent(), which means they are either the owner or an
   * admin. So `canManage` is always true here; the question is
   * which branch got them in. Both can be true simultaneously (an
   * admin editing their own event).
   */
  private viewerForOwnerOrAdmin(
    event: { hostId: string },
    user: AuthenticatedUser,
  ): EventViewerContext {
    return {
      isOwner: event.hostId === user.id,
      isAdmin: user.role === UserRole.ADMIN,
      canManage: true,
    };
  }

  // -------------------------------------------------------------------------
  // Shared helpers
  // -------------------------------------------------------------------------

  private async assertCategoryExists(categoryId: string): Promise<void> {
    const found = await this.prisma.eventCategory.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException('Unknown category.');
    }
  }

  private assertEndAfterStart(startAt: Date, endAt: Date): void {
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestException('startAt and endAt must be valid dates.');
    }
    if (endAt <= startAt) {
      throw new BadRequestException('endAt must be after startAt.');
    }
  }

  private async createWithUniqueCode(
    data: Omit<Prisma.EventUncheckedCreateInput, 'code'>,
  ): Promise<EventResponse> {
    for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
      const code = generateEventCode();
      try {
        const created = await this.prisma.event.create({
          data: { ...data, code },
          include: EVENT_INCLUDE,
        });

        this.logger.log(
          `Event created: ${created.id} (code ${created.code}) by host ${created.host.id}.`,
        );

        // The creator is by definition the owner of the event they
        // just created. No admin-bypass case applies here.
        return this.toResponse(created, {
          isOwner: true,
          isAdmin: false,
          canManage: true,
        });
      } catch (error) {
        if (this.isCodeCollision(error)) {
          this.logger.warn(
            `Event code collision on attempt ${attempt}; retrying.`,
          );
          continue;
        }
        throw error;
      }
    }
    this.logger.error(
      `Failed to allocate a unique event code after ${MAX_CODE_ATTEMPTS} attempts.`,
    );
    throw new InternalServerErrorException(
      'Could not allocate a unique event code. Please try again.',
    );
  }

  private isCodeCollision(error: unknown): boolean {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
    if (error.code !== 'P2002') return false;
    const target = error.meta?.target;
    return Array.isArray(target) && target.includes('code');
  }

  private normalizeTags(input: string[] | undefined): string[] {
    if (!input || input.length === 0) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of input) {
      const cleaned = raw.trim().toLowerCase();
      if (cleaned.length === 0) continue;
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);
      result.push(cleaned);
    }
    return result;
  }

  private toResponse(
    event: EventWithRelations,
    viewer: EventViewerContext,
  ): EventResponse {
    return {
      id: event.id,
      code: event.code,
      title: event.title,
      description: event.description,
      coverImageUrl: event.coverImageUrl,
      tags: event.tags,
      startAt: event.startAt,
      endAt: event.endAt,
      timezone: event.timezone,
      venueName: event.venueName,
      address: event.address,
      latitude: event.latitude,
      longitude: event.longitude,
      visibility: event.visibility,
      status: event.status,
      minimumAge: event.minimumAge,
      rules: event.rules,
      host: event.host,
      category: event.category,
      publishedAt: event.publishedAt,
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
      viewer,
    };
  }
}
