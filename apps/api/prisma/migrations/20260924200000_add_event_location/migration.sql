-- Phase 21: PostGIS geography column, sync trigger, and GiST index.
--
-- This migration is hand-edited. Prisma can express the plain
-- column addition (via Unsupported), but cannot express:
--   - CREATE EXTENSION
--   - the trigger function that keeps location in sync
--   - the trigger itself
--   - the GiST index on the geography column
--
-- All four are written by hand below. Prisma's drift detection
-- ignores the trigger and the index because they are not part of
-- its schema model.

-- 1. Enable PostGIS.
--
--    Idempotent: a fresh database creates the extension, an
--    existing one is left alone. This is the only migration that
--    should run CREATE EXTENSION; later phases assume it exists.
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. Add the geography column.
--
--    IF NOT EXISTS is defensive: on a fresh database the column
--    does not exist and is created here. If a hand-run of the
--    migration ever left the column present, this line is a no-op
--    rather than an error.
--
--    No data is populated here. The trigger below runs on INSERT
--    and UPDATE, so any event created before this migration exists
--    only in a dev database with no meaningful data - a re-seed is
--    the right reset, not a backfill.
ALTER TABLE "events"
  ADD COLUMN IF NOT EXISTS "location" geography(Point, 4326);

-- 3. Sync trigger function.
--
--    PostGIS uses (X, Y) = (longitude, latitude) order for
--    geographic coordinates. Reversing this is the single most
--    common PostGIS bug: latitude and longitude look similar, and
--    the function signature does not name them. The call is
--    written as ST_MakePoint(NEW.longitude, NEW.latitude) and the
--    comment is here so nobody "fixes" it later.
--
--    If either coordinate is NULL, location is set to NULL. This
--    means a draft event with a venue name but no coordinates
--    correctly has no location, and it cannot be returned by a
--    spatial query.
CREATE OR REPLACE FUNCTION events_sync_location()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."latitude" IS NOT NULL AND NEW."longitude" IS NOT NULL THEN
    NEW."location" := ST_SetSRID(
      ST_MakePoint(NEW."longitude", NEW."latitude"),
      4326
    )::geography;
  ELSE
    NEW."location" := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. Trigger.
--
--    BEFORE INSERT OR UPDATE - the function modifies NEW, which
--    only has effect in a BEFORE trigger. Firing on every UPDATE
--    (not just updates of lat/lng) keeps the rule simple: location
--    is always consistent with whatever the row now holds.
--
--    The cost of recomputing on unrelated updates is a single
--    ST_MakePoint call per row write - negligible.
DROP TRIGGER IF EXISTS events_sync_location_trigger ON "events";
CREATE TRIGGER events_sync_location_trigger
  BEFORE INSERT OR UPDATE ON "events"
  FOR EACH ROW
  EXECUTE FUNCTION events_sync_location();

-- 5. GiST spatial index.
--
--    Required for the `<->` operator (nearest-neighbor, Phase 22's
--    distance sort) and the `&&` operator (bounding-box overlap,
--    used by Phase 22's radius filter). Without it, every spatial
--    query would be a full table scan.
--
--    GiST is the correct index type for geography columns. It is
--    not the same as the GIN index on `searchVector` or `tags` -
--    different operators, different index families.
CREATE INDEX IF NOT EXISTS "events_location_gist_idx"
  ON "events" USING GIST ("location");