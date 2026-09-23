import { Global, Module } from '@nestjs/common';

import { PrismaService } from './prisma.service';

/**
 * Provides PrismaService to the whole application.
 *
 * `@Global()` means any future feature module (AuthModule, EventsModule,
 * TicketsModule...) can inject PrismaService without explicitly importing
 * PrismaModule. NestJS still requires PrismaModule to be imported once -
 * that happens in AppModule - but after that, injection is free anywhere.
 *
 * We use @Global() deliberately here because Prisma is infrastructure,
 * not a feature. Feature modules should be explicit about their
 * dependencies; infrastructure is the one reasonable exception.
 */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
