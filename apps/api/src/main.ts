// NestJS bootstrap file. This is the entry point that Node runs.
import 'reflect-metadata'; // Must load before any decorator is evaluated.

import { NestFactory } from '@nestjs/core';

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
