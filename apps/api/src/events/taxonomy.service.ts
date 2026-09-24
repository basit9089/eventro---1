import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

/**
 * A category as returned by GET /categories.
 * `sortOrder` is intentionally omitted - the server controls ordering
 * and the client preserves the returned order.
 */
export interface CategorySummary {
  id: string;
  name: string;
  slug: string;
}

export interface CategoryListResponse {
  items: CategorySummary[];
}

/**
 * A tag and how many live public events use it.
 */
export interface TagSummary {
  tag: string;
  eventCount: number;
}

export interface TagListResponse {
  items: TagSummary[];
}

/**
 * Hard upper bound on GET /tags.
 *
 * There is no realistic event platform where a discovery UI wants to
 * show more than the top 100 tags. The cap also bounds the query's
 * response size and keeps the endpoint cheap under load.
 */
const MAX_TAGS = 100;

/**
 * Read-only queries for the two taxonomies.
 *
 * Separated from EventsService because they answer different
 * questions: EventsService is about an *event*, TaxonomyService is
 * about the *vocabulary* used to describe events. Two small services
 * with clear boundaries beat one service that does both.
 */
@Injectable()
export class TaxonomyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every category, ordered by `sortOrder` then name. The result is
   * stable and small (~6 rows), so no pagination.
   */
  async listCategories(): Promise<CategoryListResponse> {
    const rows = await this.prisma.eventCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, slug: true },
    });
    return { items: rows };
  }

  /**
   * Distinct tags across live public events, most-used first.
   *
   * "Live public" means the same filter as discovery:
   *   status = PUBLISHED AND visibility = PUBLIC AND endAt > now()
   *
   * The query unnests the `tags` column and groups. At Eventra's
   * current scale this is a bounded operation on a filtered subset.
   * If the events table ever grows large enough to make this slow,
   * the correct fix is a materialized view refreshed on a schedule -
   * not a Tag model. A Tag model would still need the same
   * aggregation to compute counts.
   *
   * Raw SQL because Prisma's query builder cannot express `unnest`
   * + `GROUP BY` on an array column. The tagged template
   * parameterizes every value; there are no user inputs in this
   * query, so there is nothing to inject.
   */
  async listTags(): Promise<TagListResponse> {
    const rows = await this.prisma.$queryRaw<{ tag: string; count: bigint }[]>`
      SELECT tag, COUNT(*)::bigint AS count
      FROM "events", unnest("tags") AS tag
      WHERE "status" = 'PUBLISHED'::"EventStatus"
        AND "visibility" = 'PUBLIC'::"EventVisibility"
        AND "endAt" > now()
      GROUP BY tag
      ORDER BY COUNT(*) DESC, tag ASC
      LIMIT ${MAX_TAGS}
    `;

    return {
      // COUNT(*)::bigint returns a JS BigInt. Convert to Number:
      // tag counts are never anywhere near 2^53, so the conversion
      // is lossless. The explicit Number() is clearer than relying
      // on JSON.stringify's BigInt handling.
      items: rows.map((r) => ({ tag: r.tag, eventCount: Number(r.count) })),
    };
  }
}
