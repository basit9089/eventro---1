import { Module } from '@nestjs/common';

import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

/**
 * Admin feature module.
 *
 * The guards protecting this module (JwtAuthGuard, RolesGuard) are
 * registered globally in AppModule, so no explicit @UseGuards() is
 * needed here. The @Roles(ADMIN) decorator on the controller is the
 * only access-control code in this module.
 */
@Module({
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
