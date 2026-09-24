// Starter data for Eventra.
//
// Currently: the six event categories listed in section 10 of the
// spec. Idempotent - running it twice does not duplicate rows.
//
// Why a seed script and not a migration: categories are DATA, not
// SCHEMA. Migrations describe structure; seeds describe the initial
// rows an environment needs to be usable. Mixing them means every
// fresh deploy replays the same INSERTs, which is fragile.
//
// Run with:
//   pnpm --filter @eventra/api prisma:seed
//
// The Prisma Postgres deployment and production environments both
// run this exactly once, after `prisma migrate deploy`.

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// slug      - URL-safe identifier, unique.
// name      - Display name shown in the UI.
// sortOrder - Lower appears first in a filter list.
const categories = [
  { slug: 'parties', name: 'Parties', sortOrder: 10 },
  { slug: 'seminars', name: 'Seminars', sortOrder: 20 },
  { slug: 'conferences', name: 'Conferences', sortOrder: 30 },
  { slug: 'concerts', name: 'Concerts', sortOrder: 40 },
  { slug: 'meetups', name: 'Meetups', sortOrder: 50 },
  { slug: 'other', name: 'Other', sortOrder: 999 },
];

async function main() {
  for (const category of categories) {
    // upsert - insert if missing, otherwise leave it alone.
    // Using slug as the unique key so renaming a display name does
    // not create a duplicate.
    await prisma.eventCategory.upsert({
      where: { slug: category.slug },
      update: {
        // Update the display name and order so a later edit to this
        // file propagates to existing rows on the next seed run.
        name: category.name,
        sortOrder: category.sortOrder,
      },
      create: category,
    });
    console.log(`[seed] category "${category.slug}" ensured.`);
  }

  console.log(`\n[seed] OK - ${categories.length} categories present.`);
}

main()
  .catch((error) => {
    console.error('\n[seed] FAILED:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
