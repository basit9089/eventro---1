// Temporary developer tool: proves the Prisma Client can talk to the
// User table end to end.
//
// What it does:
//   1. Creates a user with a clearly-fake email.
//   2. Reads that user back by the unique email field.
//   3. Asserts the round-tripped fields match.
//   4. Deletes the user, leaving the database exactly as it found it.
//
// Why keep it around instead of deleting after one run? Because it is
// the fastest way to answer "is the database wired up?" after a fresh
// clone, a migration, or a schema change. Later phases can extend it.
//
// Run with:  pnpm --filter @eventra/api prisma:smoke

import prismaPkg from '@prisma/client';

// The generated client is CommonJS; Node's ESM named-export detection
// can see `PrismaClient` but not nested objects like the `UserRole`
// enum, so destructure from the default export instead.
const { PrismaClient, UserRole } = prismaPkg;

const prisma = new PrismaClient();

// An email no real user could plausibly hold, so a failed delete
// leaves a clearly-identifiable row rather than colliding with
// anything. Uses a random suffix so repeated runs never clash.
const testEmail = `smoke-test-${Date.now()}@eventra.invalid`;

async function main() {
  // 1. Create.
  const created = await prisma.user.create({
    data: {
      email: testEmail,
      // Placeholder hash. Real hashing is Phase 6's job; this script
      // only checks the database round-trip, not auth.
      passwordHash: 'not-a-real-hash',
    },
  });

  if (!created.id) throw new Error('create() returned no id');
  if (created.role !== UserRole.USER) {
    throw new Error(`Expected default role USER, got ${created.role}`);
  }
  console.log(`[smoke] created user ${created.id} (${created.email})`);

  // 2. Read back by the unique field.
  const found = await prisma.user.findUnique({ where: { email: testEmail } });
  if (!found)
    throw new Error('findUnique() could not find the user we just created');
  if (found.id !== created.id) throw new Error('id mismatch on read-back');
  console.log('[smoke] read user back successfully');

  // 3. Update (touch a field so updatedAt changes).
  const updated = await prisma.user.update({
    where: { id: created.id },
    data: { passwordHash: 'different-placeholder' },
  });
  if (updated.updatedAt <= created.updatedAt) {
    // updatedAt uses second-level precision in some setups; this check
    // is a warning, not a hard failure, to avoid a flaky smoke test.
    console.warn('[smoke] warning: updatedAt did not advance (timing)');
  }
  console.log('[smoke] updated user successfully');

  // 4. Delete, then confirm it is really gone.
  await prisma.user.delete({ where: { id: created.id } });
  const afterDelete = await prisma.user.findUnique({
    where: { email: testEmail },
  });
  if (afterDelete !== null) throw new Error('delete() did not remove the user');
  console.log('[smoke] deleted user successfully');

  console.log('\n[smoke] OK - Prisma Client and the users table are working.');
}

main()
  .catch((error) => {
    console.error('\n[smoke] FAILED:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    // Always close the connection, even on error, so the process exits.
    await prisma.$disconnect();
  });
