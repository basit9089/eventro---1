// postinstall: regenerate the Prisma Client, but only once the schema
// actually has models.
//
// Prisma 5 refuses to generate from an empty schema ("You don't have
// any models defined"), which would fail `pnpm install` - and CI's
// frozen install - until Phase 5 adds the first model. So:
//   - no models yet  -> skip cleanly (exit 0)
//   - models exist   -> run `prisma generate` strictly; real errors
//                       fail the install, as they should.
//
// When Phase 5 lands, this guard can be replaced by a plain
// `"postinstall": "prisma generate"` in package.json if desired.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const schema = readFileSync(
  new URL('../prisma/schema.prisma', import.meta.url),
  'utf8',
);
const hasModels = /^\s*model\s/m.test(schema);

if (!hasModels) {
  console.log(
    '[postinstall] prisma schema has no models yet - skipping generate.',
  );
  process.exit(0);
}

const result = spawnSync('prisma', ['generate'], {
  stdio: 'inherit',
  shell: true,
});
process.exit(result.status ?? 1);
