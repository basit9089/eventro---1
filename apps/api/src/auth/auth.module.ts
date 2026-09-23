import { Module } from '@nestjs/common';

import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

/**
 * Authentication feature module.
 *
 * PrismaModule is not imported here because it is @Global() (Phase 4).
 * Feature modules should be explicit about their dependencies in
 * general; Prisma is the one documented exception.
 */
@Module({
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
