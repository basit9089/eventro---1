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
import {
  canViewEvent,
  DISCOVERY_VISIBILITY_FILTER,
} from './event-visibility.policy';
import type { CreateEventDto } from './dto/create-event.dto';
import {
  DEFAULT_NEARBY_RADIUS_METERS,
  ListEventsQueryDto,
  MAX_LIST_LIMIT,
  type SortKey,
} from './dto/list-events-query.dto';
import type { UpdateEventDto } from './dto/update-event.dto';
import { generateEventCode } from './event-code.generator';

const MAX_CODE_ATTEMPTS = 5;

/**
 * Default page size for GET /events when the client does not send a
 * `limit`. 20 is the standard "first screenful" size for a card grid
 * on a modern device.
 */
const DEFAULT_LIST_LIMIT = 20;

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

/**
 * The slimmer shape used for list responses.
 *
 * Why a separate shape and not the full EventResponse:
 *   - A list returns 20-50 events. Including the full description
 *     (up to 20 000 chars), rules text, and every field would make
 *     a single list response ~1 MB. The card UI (Phase 28) does not
 *     need any of that.
 *   - The two shapes encode different concerns. EventSummary is what
 *     a card needs to render; EventResponse is what an event page
 *     needs. Keeping them separate means a field can move between
 *     them later without affecting the other.
 *
 * Fields deliberately absent, and why:
 *   - description, rules, minimumAge - not shown on cards.
 *   - visibility, status - a discovery list only contains PUBLISHED
 *     PUBLIC events, so both fields would be identical in every row.
 *   - viewer - the viewer's relationship to each event is not what a
 *     discovery list is for; ownership badges belong on a "my events"
 *     view (Phase 58), not public discovery.
 *   - publishedAt, createdAt, updatedAt - internal timestamps.
 */
export interface EventSummary {
  id: string;
  code: string;
  title: string;
  coverImageUrl: string | null;
  tags: string[];
  startAt: Date;
  endAt: Date;
  timezone: string;
  venueName: string | null;
  category: EventCategorySummary;
  host: EventHostSummary;

  /**
   * Straight-line distance from the query's reference point, in
   * metres, computed on the WGS84 ellipsoid.
   *
   * `null` when the query did not include `lat`/`lng`. Never
   * `null` and never `0` when it did - the reference point is a
   * location, and events are filtered to within the radius, so an
   * event at the exact reference point would return a value very
   * close to zero but not exactly zero.
   */
  distanceMeters: number | null;
}

/**
 * The list response envelope.
 *
 * `nextCursor` is null when there are no more results. A client
 * discovers "is there more?" by checking `nextCursor !== null` - the
 * alternative (`hasMore`) would be redundant.
 *
 * There is deliberately no `total` count. It would require an
 * expensive COUNT(*) on every request, it is unstable under cursor
 * pagination (new events arriving mid-scroll would change it), and
 * no UI in the roadmap needs it.
 */
export interface EventListResponse {
  items: EventSummary[];
  nextCursor: string | null;
}

/**
 * The resolved set of filters applied to a discovery query.
 *
 * Why a single object instead of one parameter per filter:
 *   The list paths already take (limit, cursor) plus every filter.
 *   Adding two more positional parameters would make the call sites
 *   hard to read and easy to get wrong. A single object is also
 *   what the two internal paths (`listWithPrisma`,
 *   `listWithRawSql`) will grow into as more filters are added.
 *
 * All fields are optional. Absent means "no constraint".
 */
interface DiscoveryFilters {
  categoryId?: string;
  tag?: string;
  // Bounds on the event's startAt (inclusive). See the DTO.
  from?: Date;
  to?: Date;

  /**
   * "Nearby" filter. When present, restricts results to events whose
   * location is within radiusMeters of (lat, lng). Rows with a NULL
   * location are excluded by the underlying spatial predicate.
   */
  near?: {
    lat: number;
    lng: number;
    radiusMeters: number;
  };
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
  // List (Phase 17, search in Phase 18, nearby in Phase 22, sort in Phase 23)
  // -------------------------------------------------------------------------

  /**
   * Paginated public discovery list.
   *
   * Orchestration only: resolves the sort, resolves the filters,
   * decodes the cursor, and dispatches to the appropriate query path.
   */
  async list(query: ListEventsQueryDto): Promise<EventListResponse> {
    const limit = Math.min(query.limit ?? DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT);
    const sort: SortKey = query.sort ?? 'date';
    const filters = await this.resolveFilters(query, sort);

    // Decode the cursor against the active sort. A cursor issued for
    // a different sort is rejected rather than silently misread.
    const cursor = query.cursor ? this.decodeCursor(query.cursor, sort) : null;

    const q = query.q?.trim() ?? '';

    // Raw SQL is required when Prisma cannot express the query:
    //   - full-text search           (searchVector @@ tsquery)
    //   - spatial filter             (ST_DWithin)
    //   - distance sort              (ST_Distance in ORDER BY)
    const needsRawPath =
      q.length > 0 || filters.near !== undefined || sort === 'distance';

    if (needsRawPath) {
      return this.listWithRawSql(q, limit, cursor, filters, sort);
    }
    return this.listWithPrisma(limit, cursor, filters, sort);
  }

  /**
   * Turn raw query-string values into a validated DiscoveryFilters.
   *
   * Extracted so both list paths (with and without search) receive
   * identical, already-validated inputs, and so future filters
   * (price, distance) have one place to plug in their own resolution
   * and validation logic.
   */
  private async resolveFilters(
    query: ListEventsQueryDto,
    sort: SortKey,
  ): Promise<DiscoveryFilters> {
    const filters: DiscoveryFilters = {};

    if (query.category) {
      const category = await this.prisma.eventCategory.findUnique({
        where: { slug: query.category.toLowerCase() },
        select: { id: true },
      });
      if (!category) {
        throw new BadRequestException(`Unknown category: ${query.category}`);
      }
      filters.categoryId = category.id;
    }

    // Tags are stored lowercase (Phase 13's normalizeTags), so
    // comparisons are lowercase too.
    if (query.tag) {
      filters.tag = query.tag.toLowerCase();
    }

    // Dates: the DTO has already checked @IsISO8601, but ISO 8601
    // strings can still fail `new Date(...)` in edge cases (e.g.
    // "2026-02-30" parses to March 2 by rollover). Guard with an
    // explicit NaN check.
    if (query.from) {
      const d = new Date(query.from);
      if (Number.isNaN(d.getTime())) {
        throw new BadRequestException('from must be a valid date.');
      }
      filters.from = d;
    }
    if (query.to) {
      const d = new Date(query.to);
      if (Number.isNaN(d.getTime())) {
        throw new BadRequestException('to must be a valid date.');
      }
      filters.to = d;
    }

    // Cross-field: from <= to. Checked here because this is the
    // first place both values exist as Dates.
    if (filters.from && filters.to && filters.from > filters.to) {
      throw new BadRequestException('from must not be after to.');
    }

    // Spatial filter: lat and lng must be supplied together.
    // class-validator cannot express "both or neither" across two
    // optional fields cleanly, so it is checked here.
    const hasLat = query.lat !== undefined;
    const hasLng = query.lng !== undefined;
    const hasRadius = query.radius !== undefined;

    if (hasLat !== hasLng) {
      throw new BadRequestException('lat and lng must be provided together.');
    }

    if (hasLat && hasLng) {
      // At this point both are defined; TypeScript needs the guard.
      // The DTO's @IsLatitude/@IsLongitude already bounded the range.
      filters.near = {
        lat: query.lat as number,
        lng: query.lng as number,
        radiusMeters: query.radius ?? DEFAULT_NEARBY_RADIUS_METERS,
      };
    } else if (hasRadius) {
      // radius without lat/lng has no meaning. Silently ignoring it
      // would hide a client bug; returning 400 surfaces it.
      throw new BadRequestException('radius requires lat and lng.');
    }

    // sort=distance is meaningless without a reference point. The
    // DTO only guarantees `sort` is a supported value, not that it
    // is consistent with the spatial filters. That consistency is
    // this method's job, same as the lat/lng pair check above.
    if (sort === 'distance' && !filters.near) {
      throw new BadRequestException('sort=distance requires lat and lng.');
    }

    return filters;
  }

  /**
   * Discovery list via the plain Prisma query builder.
   *
   * Only reachable when neither search, `near`, nor `distance` sort
   * is active (see list()). Supports two of the three sorts:
   * `date` and `newest`. `distance` can never reach this path.
   */
  private async listWithPrisma(
    limit: number,
    cursor: { value: Date | number; id: string } | null,
    filters: DiscoveryFilters,
    sort: SortKey,
  ): Promise<EventListResponse> {
    const where: Prisma.EventWhereInput = {
      ...DISCOVERY_VISIBILITY_FILTER,
      endAt: { gt: new Date() },
    };

    if (filters.categoryId) where.categoryId = filters.categoryId;
    // Prisma's `has` maps to Postgres's `@>` operator (GIN-accelerated).
    if (filters.tag) where.tags = { has: filters.tag };
    // Date range on startAt. Both bounds are inclusive.
    if (filters.from || filters.to) {
      const startAtFilter: Prisma.DateTimeFilter = {};
      if (filters.from) startAtFilter.gte = filters.from;
      if (filters.to) startAtFilter.lte = filters.to;
      where.startAt = startAtFilter;
    }

    // Cursor: appended as an OR clause (Prisma joins top-level keys
    // with AND). Which column the cursor's value orders against
    // depends on the active sort.
    if (cursor) {
      if (sort === 'newest') {
        where.OR = [
          { publishedAt: { lt: cursor.value as Date } },
          {
            publishedAt: cursor.value as Date,
            id: { gt: cursor.id },
          },
        ];
      } else {
        // date (the only other sort that reaches this path)
        where.OR = [
          { startAt: { gt: cursor.value as Date } },
          { startAt: cursor.value as Date, id: { gt: cursor.id } },
        ];
      }
    }

    // newest: publishedAt DESC. THE ONLY branch that differs from
    // `date` inside this method.
    if (sort === 'newest') {
      // Every event in the discovery feed is PUBLISHED (the status
      // filter above guarantees it), so no IS NOT NULL guard is
      // needed on this path.
      const rows = await this.prisma.event.findMany({
        where,
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        take: limit + 1,
        include: EVENT_INCLUDE,
      });

      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const lastRow = page[page.length - 1];

      return {
        items: page.map((row) => this.toSummary(row, null)),
        nextCursor:
          hasMore && lastRow
            ? this.encodeCursor({
                sort,
                value: lastRow.publishedAt as Date,
                id: lastRow.id,
              })
            : null,
      };
    }

    // date (default)
    const rows = await this.prisma.event.findMany({
      where,
      orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
      include: EVENT_INCLUDE,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const lastRow = page[page.length - 1];

    return {
      items: page.map((row) => this.toSummary(row, null)),
      nextCursor:
        hasMore && lastRow
          ? this.encodeCursor({
              sort,
              value: lastRow.startAt,
              id: lastRow.id,
            })
          : null,
    };
  }

  /**
   * The raw-SQL path. Handles any combination of full-text search,
   * the `near` filter, and the `distance` sort. When none of those
   * are active, this method is not called (see list()).
   *
   * Structure:
   *   1. Raw SELECT of `(id, startAt, publishedAt?, distance_m?)`
   *      for the matching rows, applying every active filter and
   *      the cursor.
   *   2. Prisma findMany on those ids to hydrate relations and
   *      build the full EventSummary objects, then render them in
   *      the raw SQL's (sort-specific) sequence.
   *
   * The two optional sort columns are selected as NULL when their
   * sort is not active, so the row shape is stable across calls.
   *
   * The `q` parameter is required by the signature but may be an
   * empty string, which the SQL fragments below treat as "skip the
   * full-text predicate". This keeps the caller's branching simple
   * while allowing the same SQL to serve both cases.
   */
  private async listWithRawSql(
    q: string,
    limit: number,
    cursor: { value: Date | number; id: string } | null,
    filters: DiscoveryFilters,
    sort: SortKey,
  ): Promise<EventListResponse> {
    const hasSearch = q.length > 0;
    const searchFragment = hasSearch
      ? Prisma.sql`AND "searchVector" @@ websearch_to_tsquery('english', ${q})`
      : Prisma.empty;

    // The `newest` sort reads publishedAt, which is NULL while an
    // event is a draft. In the discovery scope every row is
    // PUBLISHED (the status filter below guarantees it), so this
    // guard is belts-and-braces: it states the intent and keeps the
    // `newest` cursor sound even if a cancelled event ever reached
    // this query by mistake elsewhere.
    const newestGuardFragment =
      sort === 'newest'
        ? Prisma.sql`AND "publishedAt" IS NOT NULL`
        : Prisma.empty;

    // Only the `newest` sort needs the actual publishedAt value;
    // every other sort selects NULL so the row shape stays uniform.
    const newestFragment =
      sort === 'newest'
        ? Prisma.sql`"publishedAt"`
        : Prisma.sql`NULL::timestamp AS "publishedAt"`;

    const categoryFragment = filters.categoryId
      ? Prisma.sql`AND "categoryId" = ${filters.categoryId}`
      : Prisma.empty;

    // `tags @> ARRAY[${tag}]::text[]` is the Postgres array containment
    // operator. `@>` means "left side contains right side as a
    // sub-array"; with a single-element right side it is equivalent to
    // "array contains this element". Uses the GIN index on `tags`.
    const tagFragment = filters.tag
      ? Prisma.sql`AND "tags" @> ARRAY[${filters.tag}]::text[]`
      : Prisma.empty;

    // Date range. Both bounds inclusive; either may be absent.
    // `Prisma.sql` parameterizes the Date values the same way it
    // parameterizes strings, so there is no injection surface here.
    const fromFragment = filters.from
      ? Prisma.sql`AND "startAt" >= ${filters.from}`
      : Prisma.empty;
    const toFragment = filters.to
      ? Prisma.sql`AND "startAt" <= ${filters.to}`
      : Prisma.empty;

    // The spatial section. `ref` is a geography point constructed
    // from the caller's lat/lng. `ST_DWithin` filters by radius;
    // `ST_Distance` computes the value surfaced as distanceMeters
    // and used by the `distance` sort. Both use the GiST index on
    // `location`.
    //
    // `distanceExpr` is defined once and reused in three places:
    //   - the SELECT alias `distance_m`
    //   - the `distance` ORDER BY (via the alias - legal there)
    //   - the `distance` cursor clause (below)
    // The cursor clause must repeat the expression rather than name
    // the alias: Postgres evaluates WHERE before the SELECT list, so
    // output-column aliases are not visible in WHERE.
    let distanceExpr = Prisma.sql`NULL::double precision`;
    let distanceFragment = Prisma.sql`${distanceExpr} AS distance_m`;
    let nearFragment = Prisma.empty;

    if (filters.near) {
      // Note the order in ST_MakePoint: (longitude, latitude). This
      // mirrors the trigger's convention (Phase 21) and is the
      // source of the most common PostGIS bug. Do not "fix" it.
      const ref = Prisma.sql`ST_SetSRID(ST_MakePoint(${filters.near.lng}, ${filters.near.lat}), 4326)::geography`;
      distanceExpr = Prisma.sql`ST_Distance("location", ${ref})::double precision`;
      distanceFragment = Prisma.sql`${distanceExpr} AS distance_m`;
      nearFragment = Prisma.sql`AND ST_DWithin("location", ${ref}, ${filters.near.radiusMeters})`;
    }

    // Cursor. Which column the cursor's value orders against depends
    // on the active sort. For `distance` the ORDER BY may use the
    // SELECT alias, but WHERE cannot - so the expression is repeated
    // here (see the note above).
    const cursorFragment = cursor
      ? sort === 'newest'
        ? Prisma.sql`AND ("publishedAt" < ${cursor.value as Date} OR ("publishedAt" = ${cursor.value as Date} AND "id" > ${cursor.id}))`
        : sort === 'distance'
          ? Prisma.sql`AND (${distanceExpr} > ${cursor.value as number} OR (${distanceExpr} = ${cursor.value as number} AND "id" > ${cursor.id}))`
          : // date
            Prisma.sql`AND ("startAt" > ${cursor.value as Date} OR ("startAt" = ${cursor.value as Date} AND "id" > ${cursor.id}))`
      : Prisma.empty;

    const orderByFragment =
      sort === 'newest'
        ? Prisma.sql`"publishedAt" DESC, "id" ASC`
        : sort === 'distance'
          ? Prisma.sql`distance_m ASC, "id" ASC`
          : // date
            Prisma.sql`"startAt" ASC, "id" ASC`;

    const idRows = await this.prisma.$queryRaw<
      {
        id: string;
        startAt: Date;
        publishedAt: Date | null;
        distance_m: number | null;
      }[]
    >`
      SELECT "id", "startAt", ${newestFragment}, ${distanceFragment}
      FROM "events"
      WHERE "status" = 'PUBLISHED'::"EventStatus"
        AND "visibility" = 'PUBLIC'::"EventVisibility"
        AND "endAt" > now()
        ${searchFragment}
        ${categoryFragment}
        ${tagFragment}
        ${fromFragment}
        ${toFragment}
        ${nearFragment}
        ${newestGuardFragment}
        ${cursorFragment}
      ORDER BY ${orderByFragment}
      LIMIT ${limit + 1}
    `;

    const hasMore = idRows.length > limit;
    const pageRows = hasMore ? idRows.slice(0, limit) : idRows;

    if (pageRows.length === 0) {
      return { items: [], nextCursor: null };
    }

    // Normalize each raw row to a single cursor `value`, so the code
    // below (distance reconstruction, hydration ordering, nextCursor
    // encoding) is agnostic to which sort supplied it.
    const rows = pageRows.map((r) => ({
      ...r,
      value: (sort === 'newest'
        ? r.publishedAt
        : sort === 'distance'
          ? r.distance_m
          : r.startAt) as Date | number,
    }));

    // Hydrate. The map from id -> distance survives the round trip
    // to Prisma and back.
    const distanceById = new Map<string, number | null>(
      rows.map((r) => [r.id, r.distance_m]),
    );

    const events = await this.prisma.event.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      include: EVENT_INCLUDE,
    });

    // findMany returns rows in no guaranteed order. Render them in
    // the raw SQL's (sort-specific) sequence instead.
    const byId = new Map(events.map((e) => [e.id, e]));
    const orderedEvents = rows
      .map((r) => byId.get(r.id))
      .filter((e): e is EventWithRelations => e !== undefined);

    const lastRow = rows[rows.length - 1];

    return {
      items: orderedEvents.map((e) =>
        this.toSummary(e, distanceById.get(e.id) ?? null),
      ),
      nextCursor:
        hasMore && lastRow
          ? this.encodeCursor({
              sort,
              value: lastRow.value,
              id: lastRow.id,
            })
          : null,
    };
  }

  /**
   * Encode a cursor from the last row of a page.
   *
   * Format: base64url( "<sort>|<raw value>|<id>" ). The raw value is
   * the sort key's natural serialization:
   *
   *   date      startAt.toISOString()   (a full ISO 8601 instant)
   *   newest    publishedAt.toISOString()
   *   distance  the distance in metres as a plain number
   *
   * base64url is URL-safe (no `+`, `/`, or `=` padding), so the
   * token can be passed as a query parameter without escaping.
   *
   * The format is not a public contract. If a future phase changes
   * the sort key, the encoding changes and old cursors become
   * invalid - which is fine, because a client should discard its
   * cursor whenever the query parameters change.
   */
  private encodeCursor(params: {
    sort: SortKey;
    value: Date | number;
    id: string;
  }): string {
    const rawValue =
      params.sort === 'distance'
        ? `${params.value as number}`
        : (params.value as Date).toISOString();

    return Buffer.from(
      `${params.sort}|${rawValue}|${params.id}`,
      'utf8',
    ).toString('base64url');
  }

  /**
   * Decode a cursor from a client request.
   *
   * Throws BadRequestException on any malformed input. Two failure
   * modes with distinct messages:
   *
   *   "Invalid cursor."       - malformed (fewer than 3 parts, empty
   *                             id, an unparseable Date, or a
   *                             non-numeric distance value)
   *   "Cursor does not match the active sort." - well-formed but
   *                             issued for a different sort
   *
   * A cursor is never "wrong", just stale - the client should
   * discard it and re-issue the query. The two messages make it
   * obvious which kind of staleness it is.
   */
  private decodeCursor(
    cursor: string,
    expectedSort: SortKey,
  ): { value: Date | number; id: string } {
    // Buffer.from with 'base64url' is lenient with malformed input -
    // it decodes to garbage rather than throwing. So the validation
    // below is where we catch bad cursors, not the decode step.
    const decoded = Buffer.from(cursor, 'base64url').toString('utf8');

    const firstPipe = decoded.indexOf('|');
    const secondPipe = decoded.indexOf('|', firstPipe + 1);
    if (firstPipe === -1 || secondPipe === -1) {
      throw new BadRequestException('Invalid cursor.');
    }

    const sort = decoded.slice(0, firstPipe);
    const rawValue = decoded.slice(firstPipe + 1, secondPipe);
    const id = decoded.slice(secondPipe + 1);

    if (id.length === 0) {
      throw new BadRequestException('Invalid cursor.');
    }

    if (sort !== expectedSort) {
      throw new BadRequestException('Cursor does not match the active sort.');
    }

    let value: Date | number;
    if (expectedSort === 'distance') {
      value = Number(rawValue);
      if (!Number.isFinite(value)) {
        throw new BadRequestException('Invalid cursor.');
      }
    } else {
      value = new Date(rawValue);
      if (Number.isNaN(value.getTime())) {
        throw new BadRequestException('Invalid cursor.');
      }
    }

    return { value, id };
  }

  /**
   * Map a Prisma row to the list-shape summary.
   *
   * Explicit field mapping, same discipline as toResponse(): adding
   * a column to `Event` does not leak through a list endpoint until
   * this method is deliberately updated.
   *
   * `distanceMeters` comes from the raw-SQL path's distance_m column
   * (or null for the pure-Prisma path); it is never recovered from
   * the Prisma row.
   */
  private toSummary(
    event: EventWithRelations,
    distanceMeters: number | null,
  ): EventSummary {
    return {
      id: event.id,
      code: event.code,
      title: event.title,
      coverImageUrl: event.coverImageUrl,
      tags: event.tags,
      startAt: event.startAt,
      endAt: event.endAt,
      timezone: event.timezone,
      venueName: event.venueName,
      category: event.category,
      host: event.host,
      distanceMeters,
    };
  }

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
