import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  EventStatus,
  EventVisibility,
  Prisma,
  type UserRole,
} from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import type { CreateEventDto } from './dto/create-event.dto';
import { generateEventCode } from './event-code.generator';

/**
 * How many times to retry on a code collision before giving up.
 *
 * With 100,000 possible codes and a realistically small table, the
 * per-attempt collision probability is low and drops fast: at 1,000
 * events it is ~1%, at 10,000 it is ~10%. Five attempts makes total
 * failure probability effectively zero until the table holds tens of
 * thousands of live events - and by then a longer code or a
 * different strategy will be the right answer anyway.
 */
const MAX_CODE_ATTEMPTS = 5;

/** Safe summary of the event's host, embedded in the response. */
export interface EventHostSummary {
  id: string;
  role: UserRole;
}

/** Safe summary of the event's category, embedded in the response. */
export interface EventCategorySummary {
  id: string;
  name: string;
  slug: string;
}

/**
 * The response shape for a single event.
 *
 * Explicitly constructed, not spread from the Prisma row. This
 * guarantees that adding a new column to `Event` in a future phase
 * cannot accidentally leak through this endpoint until the author
 * updates `toResponse`.
 *
 * `host.email` is deliberately NOT included. The host's email is
 * not needed to render an event, and exposing it would be a privacy
 * leak the moment this same shape is reused on a public "get event"
 * endpoint in a later phase.
 */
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
  createdAt: Date;
  updatedAt: Date;
}

/** Prisma payload type for an Event with its embedded relations. */
type EventWithRelations = Prisma.EventGetPayload<{
  include: {
    host: { select: { id: true; role: true } };
    category: { select: { id: true; name: true; slug: true } };
  };
}>;

/** Prisma include clause reused by every method that returns an EventResponse. */
const EVENT_INCLUDE = {
  host: { select: { id: true, role: true } },
  category: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.EventInclude;

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a new event owned by `hostId`.
   *
   * `hostId` MUST come from the authenticated user (see controller).
   * It is never read from the request body.
   */
  async create(hostId: string, dto: CreateEventDto): Promise<EventResponse> {
    // 1. The category must exist. Doing this explicitly (rather than
    //    relying on the foreign key to reject) lets us return a clean
    //    400 instead of a Prisma P2003 that maps to a 500.
    const category = await this.prisma.eventCategory.findUnique({
      where: { id: dto.categoryId },
      select: { id: true },
    });
    if (!category) {
      throw new BadRequestException('Unknown category.');
    }

    // 2. Normalise tags. Lowercase, trim, drop empty, dedupe.
    const tags = this.normalizeTags(dto.tags);

    // 3. Convert ISO strings to Date objects. The DTO's @IsISO8601
    //    guarantees these parse; `new Date(...)` here is safe.
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);

    // 4. Build the row. `status` is deliberately not set - the
    //    schema defaults it to DRAFT. Publishing is a separate action
    //    (Phase 14). `hostId` comes from the caller, not the DTO.
    const data: Omit<Prisma.EventUncheckedCreateInput, 'code'> = {
      hostId,
      categoryId: category.id,
      title: dto.title, // already trimmed by @Transform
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

    // 5. Insert with a unique code, retrying on collision.
    return this.createWithUniqueCode(data);
  }

  /**
   * Attempt to insert the event with a random code. On a P2002
   * unique violation *on the code column specifically*, retry with a
   * fresh code. Any other error propagates unchanged.
   *
   * Why retry-on-insert and not check-then-insert:
   *   Check-then-insert has a race: two concurrent creates could both
   *   see a free code and both try to insert. The second insert would
   *   fail with P2002 anyway, so we would end up retrying regardless.
   *   Trying the insert directly is a single round-trip in the common
   *   case, and the retry loop is identical.
   */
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
        return this.toResponse(created);
      } catch (error) {
        if (this.isCodeCollision(error)) {
          this.logger.warn(
            `Event code collision on attempt ${attempt}; retrying.`,
          );
          continue;
        }
        // Any other error (FK violation, DB down, ...) should not be
        // retried - it will fail the same way again.
        throw error;
      }
    }

    // Exhausted retries. Extremely unlikely in practice.
    this.logger.error(
      `Failed to allocate a unique event code after ${MAX_CODE_ATTEMPTS} attempts.`,
    );
    throw new InternalServerErrorException(
      'Could not allocate a unique event code. Please try again.',
    );
  }

  /**
   * Is this error a P2002 unique-constraint violation on `code`?
   *
   * Prisma exposes the affected columns in `error.meta.target`. We
   * check specifically for "code" so a future unique constraint on
   * some other column does not silently trigger an infinite retry
   * loop on a column that will never change.
   */
  private isCodeCollision(error: unknown): boolean {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
    if (error.code !== 'P2002') return false;

    const target = error.meta?.target;
    return Array.isArray(target) && target.includes('code');
  }

  /**
   * Tags are stored lowercase, trimmed, deduplicated, and in the
   * order the client sent them. Empty strings are dropped so the
   * stored array never contains "" or "  ".
   */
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

  /**
   * Map a Prisma row to the public response shape. Explicit field
   * mapping: adding a column to `Event` in a later phase does not
   * leak through here until someone updates this method.
   */
  private toResponse(event: EventWithRelations): EventResponse {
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
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
    };
  }
}
