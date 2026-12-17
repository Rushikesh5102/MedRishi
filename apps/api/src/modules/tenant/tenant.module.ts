import { Module } from '@nestjs/common';
import { TenantAuthService } from './tenant-auth.service.js';
import { TenantAdminService } from './tenant-admin.service.js';
import { TenantController } from './tenant.controller.js';
import { BranchAccessGuard, PermissionsGuard, TenantContextGuard } from './tenant.guards.js';

@Module({
  controllers: [TenantController],
  providers: [
    TenantAuthService,
    TenantAdminService,
    TenantContextGuard,
    PermissionsGuard,
    BranchAccessGuard,
  ],
  exports: [
    TenantAuthService,
    TenantContextGuard,
    PermissionsGuard,
    BranchAccessGuard,
  ],
})
export class TenantModule {}
