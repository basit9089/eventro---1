import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';

import { AdminModule } from './admin/admin.module';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { EventsModule } from './events/events.module';
import { PrismaModule } from './prisma/prisma.module';

/**
 * Root module.
 *
 * The two APP_GUARD providers below make authentication and role
 * enforcement global: every route in the app runs through both
 * guards, in the order they are declared.
 *
 *   JwtAuthGuard runs first: reads the token, sets request.user.
 *   RolesGuard runs second: reads @Roles() metadata and checks
 *                            request.user.role.
 *
 * NestJS runs APP_GUARD providers in declaration order, so the order
 * here is load-bearing. Swapping them would break role checks
 * (RolesGuard would see no user yet).
 */
@Module({
  imports: [PrismaModule, AuthModule, EventsModule, AdminModule],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
