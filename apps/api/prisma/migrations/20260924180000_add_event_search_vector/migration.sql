-- Phase 18: full-text search on events.
--
-- Prisma generated a stub for this migration from the schema diff,
-- but it does not support generated columns. The file below has been
-- hand-edited to add a `GENERATED ALWAYS AS ... STORED` expression
-- and to include the GIN index. Everything the stub had is preserved
-- (the column exists, the index exists, with the same name), so
-- Prisma's drift detection sees a match.

-- Drop the plain column the stub would have added, in case the
-- migration is being re-run on a database where it was already
-- applied. This makes the migration idempotent enough to survive a
-- local reset.
ALTER TABLE "events" DROP COLUMN IF EXISTS "searchVector";

-- Add the generated column.
--
-- The weighting is deliberate:
--   'A' is the highest weight, 'B' is one step down, 'C' and 'D'
--   follow. Since we are not sorting by relevance yet, weight only
--   affects the `ts_rank` value if/when we later expose it - but
--   setting it now means no schema change is needed when that
--   happens.
--
-- `coalesce(..., '')` guards against NULL title or description. Both
-- columns are non-null in the schema today, but coalescing means the
-- expression is correct even if a future migration relaxes that.
--
-- `'english'` is the text search configuration. It controls stemming
-- ("running" matches "run") and stopword removal ("the", "and" are
-- dropped). Choosing 'english' is correct for the current user base;
-- a future phase could add a second language column if the product
-- goes multilingual.
ALTER TABLE "events"
ADD COLUMN "searchVector" tsvector
GENERATED ALWAYS AS (
  setweight(to_tsvector('english', coalesce("title", '')), 'A') ||
  setweight(to_tsvector('english', coalesce("description", '')), 'B')
) STORED;

-- GIN index on the generated column. This is the index the search
-- query will use to find matching rows without scanning the table.
CREATE INDEX "events_searchVector_idx" ON "events" USING GIN ("searchVector");