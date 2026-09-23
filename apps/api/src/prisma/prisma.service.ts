import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

/**
 * Wraps PrismaClient in a NestJS service.
 *
 * Why wrap it at all? NestJS wants providers to have lifecycle hooks so
 * it can open resources at startup and close them at shutdown. Prisma's
 * `$connect()` and `$disconnect()` need to be called at exactly those
 * moments, and a plain `new PrismaClient()` sitting in a file gives us
 * no place to hook that in.
 *
 * Extending PrismaClient means every Prisma method (`user.findMany()`,
 * `event.create()`, etc.) is available directly on this service once
 * models exist in Phase 5 onward.
 */
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  // NestJS's built-in logger. Uses the class name as context so log
  // lines are traceable to this service.
  private readonly logger = new Logger(PrismaService.name);

  // Called once, when NestJS finishes constructing the module graph.
  // Opening the connection here means the app fails fast if the
  // database is unreachable, instead of failing on the first query.
  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Connected to the database.');
  }

  // Called once, when the app is shutting down (SIGINT/SIGTERM, or a
  // clean stop). Closing the connection lets the database release it
  // immediately instead of waiting for a timeout.
  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    this.logger.log('Disconnected from the database.');
  }
}
