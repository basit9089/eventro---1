// Smoke test: create a user, a category (or reuse a seeded one),
// and an event. Verify relations and enum defaults. Clean up.
//
// Run with:
//   pnpm --filter @eventra/api exec dotenv -e ../../.env -- node scripts/prisma-smoke-events.mjs

import { PrismaClient, EventVisibility, EventStatus } from '@prisma/client';

const prisma = new PrismaClient();

const testEmail = `smoke-events-${Date.now()}@eventra.invalid`;

async function main() {
  // 1. Create a test host.
  const host = await prisma.user.create({
    data: { email: testEmail, passwordHash: 'not-a-real-hash', role: 'HOST' },
  });
  console.log(`[smoke-events] host created: ${host.id}`);

  // 2. Reuse a seeded category.
  const category = await prisma.eventCategory.findUnique({
    where: { slug: 'parties' },
  });
  if (!category)
    throw new Error('Category "parties" not found - run prisma:seed first.');
  console.log(`[smoke-events] category found: ${category.id}`);

  // 3. Create an event with the minimal required fields.
  const startAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const endAt = new Date(startAt.getTime() + 3 * 60 * 60 * 1000);

  const event = await prisma.event.create({
    data: {
      code: String(Date.now()).slice(-5),
      hostId: host.id,
      categoryId: category.id,
      title: 'Smoke Test Party',
      description: 'Automated smoke test event - safe to delete.',
      startAt,
      endAt,
      timezone: 'Africa/Lagos',
      tags: ['smoke', 'test'],
    },
  });

  // 4. Verify enum defaults.
  if (event.visibility !== EventVisibility.PUBLIC) {
    throw new Error(
      `Expected default visibility PUBLIC, got ${event.visibility}`,
    );
  }
  if (event.status !== EventStatus.DRAFT) {
    throw new Error(`Expected default status DRAFT, got ${event.status}`);
  }
  console.log(`[smoke-events] event created: ${event.id} (code ${event.code})`);

  // 5. Verify the host relation.
  const withHost = await prisma.event.findUnique({
    where: { id: event.id },
    include: { host: true, category: true },
  });
  if (!withHost || withHost.host.id !== host.id)
    throw new Error('host relation broken');
  if (withHost.category.slug !== 'parties')
    throw new Error('category relation broken');
  console.log('[smoke-events] relations verified');

  // 6. Clean up. Cascade should remove the event when the user goes.
  await prisma.user.delete({ where: { id: host.id } });
  const leftover = await prisma.event.findUnique({ where: { id: event.id } });
  if (leftover !== null) {
    throw new Error(
      'cascade delete of events did not fire when host was deleted',
    );
  }
  console.log('[smoke-events] cleanup verified (cascade worked)');

  console.log(
    '\n[smoke-events] OK - Event and EventCategory models are working.',
  );
}

main()
  .catch((error) => {
    console.error('\n[smoke-events] FAILED:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
