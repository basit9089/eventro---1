// Smoke test for the PostGIS foundation added in Phase 21.
//
// Verifies three things:
//   1. The location column is populated by the trigger when an
//      event is created with latitude/longitude.
//   2. ST_Distance returns a plausible value for two events with
//      known coordinates.
//   3. Updating latitude recomputes location via the trigger.
//
// Run with:
//   pnpm --filter @eventra/api prisma:postgis-smoke

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const testEmail = `postgis-smoke-${Date.now()}@eventra.invalid`;

// Coordinates chosen so the distance is easy to verify by hand.
// Lagos:  (6.4281, 3.4219)
// Nearby: (6.4371, 3.4219) - 0.009 degrees north, ~1000 m.
// 1 degree of latitude is ~111,111 m, so 0.009 * 111,111 = ~1000 m.
const LAGOS = { lat: 6.4281, lng: 3.4219 };
const NEARBY = { lat: 6.4371, lng: 3.4219 };

async function main() {
  // Setup: a host and a category.
  const host = await prisma.user.create({
    data: { email: testEmail, passwordHash: 'x', role: 'HOST' },
  });

  const category = await prisma.eventCategory.findUnique({
    where: { slug: 'parties' },
    select: { id: true },
  });
  if (!category)
    throw new Error('Category "parties" not found - run prisma:seed first.');

  const base = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const end = new Date(base.getTime() + 3 * 60 * 60 * 1000);

  // 1. Create an event with coordinates. The trigger should set location.
  const lagosEvent = await prisma.event.create({
    data: {
      code: String(Date.now()).slice(-5),
      hostId: host.id,
      categoryId: category.id,
      title: 'PostGIS Smoke Lagos',
      description: 'Automated smoke test.',
      startAt: base,
      endAt: end,
      timezone: 'Africa/Lagos',
      latitude: LAGOS.lat,
      longitude: LAGOS.lng,
    },
  });
  console.log(`[postgis-smoke] created Lagos event ${lagosEvent.id}`);

  // Query the location column as GeoJSON. Prisma cannot select
  // `Unsupported` columns directly, so we use raw SQL. This also
  // proves the trigger fired: if location were NULL, the cast in
  // ST_AsGeoJSON would fail or return null.
  const lagosLoc = await prisma.$queryRaw`
    SELECT ST_AsGeoJSON("location")::text AS geojson
    FROM "events" WHERE "id" = ${lagosEvent.id}
  `;
  console.log(`[postgis-smoke] Lagos location: ${lagosLoc[0].geojson}`);
  if (!lagosLoc[0].geojson) {
    throw new Error('location was not populated by the trigger on INSERT');
  }
  // GeoJSON uses (lng, lat) order - same as PostGIS itself.
  const parsed = JSON.parse(lagosLoc[0].geojson);
  if (parsed.type !== 'Point') throw new Error('location is not a Point');
  if (Math.abs(parsed.coordinates[0] - LAGOS.lng) > 0.0001) {
    throw new Error(
      `longitude mismatch: got ${parsed.coordinates[0]}, expected ${LAGOS.lng}`,
    );
  }
  if (Math.abs(parsed.coordinates[1] - LAGOS.lat) > 0.0001) {
    throw new Error(
      `latitude mismatch: got ${parsed.coordinates[1]}, expected ${LAGOS.lat}`,
    );
  }

  // 2. Create a second event ~1 km north. Verify ST_Distance.
  const nearbyEvent = await prisma.event.create({
    data: {
      code: String(Date.now() + 1).slice(-5),
      hostId: host.id,
      categoryId: category.id,
      title: 'PostGIS Smoke Nearby',
      description: 'Automated smoke test.',
      startAt: base,
      endAt: end,
      timezone: 'Africa/Lagos',
      latitude: NEARBY.lat,
      longitude: NEARBY.lng,
    },
  });

  const distanceRows = await prisma.$queryRaw`
    SELECT ST_Distance(a."location", b."location") AS meters
    FROM "events" a, "events" b
    WHERE a."id" = ${lagosEvent.id} AND b."id" = ${nearbyEvent.id}
  `;
  const meters = Number(distanceRows[0].meters);
  console.log(
    `[postgis-smoke] distance between the two events: ${meters.toFixed(1)} m`,
  );

  // Expected ~1000 m. Allow a range to account for geodesic vs.
  // planar approximation and WGS84 ellipsoid effects.
  if (meters < 900 || meters > 1100) {
    throw new Error(`distance is ${meters.toFixed(1)} m, expected ~1000 m`);
  }

  // 3. Update the Lagos event's latitude. The trigger should
  //    recompute location without any application code doing so.
  const movedLat = LAGOS.lat + 0.1; // ~11 km north.
  await prisma.event.update({
    where: { id: lagosEvent.id },
    data: { latitude: movedLat },
  });

  const afterRows = await prisma.$queryRaw`
    SELECT
      ST_Y("location"::geometry) AS lat,
      ST_X("location"::geometry) AS lng
    FROM "events" WHERE "id" = ${lagosEvent.id}
  `;
  const after = afterRows[0];
  console.log(
    `[postgis-smoke] after update: lat=${Number(after.lat).toFixed(4)} lng=${Number(after.lng).toFixed(4)}`,
  );
  if (Math.abs(Number(after.lat) - movedLat) > 0.0001) {
    throw new Error(
      `location was not recomputed on UPDATE: expected lat ${movedLat}, got ${after.lat}`,
    );
  }

  // Cleanup. Cascade from user removes both events.
  await prisma.user.delete({ where: { id: host.id } });

  console.log('\n[postgis-smoke] OK - PostGIS foundation is working.');
}

main()
  .catch((error) => {
    console.error('\n[postgis-smoke] FAILED:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
