import 'reflect-metadata'; // Must load before any decorator is evaluated.

import { resolve } from 'node:path';

import { NestFactory } from '@nestjs/core';
import { config as loadEnv } from 'dotenv';

// Load environment variables from the repo-root .env BEFORE anything
// that might read them - in particular, before PrismaClient is
// constructed inside NestJS.
//
// `process.cwd()` when running `pnpm --filter @eventra/api dev` is
// `apps/api`, so the root .env is two levels up. The path is resolved
// from this file's location instead of the cwd to keep it stable
// regardless of how the process is launched.
loadEnv({ path: resolve(__dirname, '../../../.env') });

import { AppModule } from './app.module';

// Reads the port from the environment. Default 3001 keeps the API
// off the frontend's 3000, so both can run at the same time.
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);

  // Simple, readable startup line so we can see the API is alive.
  console.log(`[api] listening on http://localhost:${port}`);
}

// Kick off the app. Errors during startup are fatal.
void bootstrap();
