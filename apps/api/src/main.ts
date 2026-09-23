import 'reflect-metadata'; // Must load before any decorator is evaluated.

import { resolve } from 'node:path';

import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { config as loadEnv } from 'dotenv';

// Load environment variables from the repo-root .env BEFORE anything
// that might read them - in particular, before PrismaClient is
// constructed inside NestJS.
loadEnv({ path: resolve(__dirname, '../../../.env') });

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  // Global input validation. Every DTO with class-validator
  // decorators is enforced on every request, in every controller,
  // with no per-endpoint wiring.
  //
  //   whitelist              strip fields that have no decorator
  //   forbidNonWhitelisted   ...and reject the request instead of
  //                          silently dropping them, so clients
  //                          learn they sent something wrong
  //   transform              convert the request body into a real
  //                          instance of the DTO class so its
  //                          decorators actually run
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);

  // Simple, readable startup line so we can see the API is alive.
  console.log(`[api] listening on http://localhost:${port}`);
}

void bootstrap();
