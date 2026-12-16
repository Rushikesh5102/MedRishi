import { Module } from '@nestjs/common';
import { PlatformAuthService } from './platform-auth.service.js';
import { PlatformControlService } from './platform-control.service.js';
import { PlatformController } from './platform.controller.js';
import { PlatformJwtGuard, PlatformRoleGuard } from './platform.guards.js';

@Module({
  controllers: [PlatformController],
  providers: [PlatformAuthService, PlatformControlService, PlatformJwtGuard, PlatformRoleGuard],
})
export class PlatformModule {}
