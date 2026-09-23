import { Module } from '@nestjs/common';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';

// Root module. Every future feature module (events, tickets...)
// will be imported here.
@Module({
  // PrismaModule is imported once, globally. Any feature module added
  // later can inject PrismaService without re-importing it.
  imports: [PrismaModule, AuthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
