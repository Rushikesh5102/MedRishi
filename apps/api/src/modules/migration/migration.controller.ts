import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import {
  createMigrationPairingSchema,
  finalizeMigrationPreviewSchema,
  uploadMigrationChunkSchema,
  type CreateMigrationPairingInput,
  type FinalizeMigrationPreviewInput,
  type UploadMigrationChunkInput,
} from '@medrishi/validation';
import { ZodValidationPipe } from '../../common/http-pipeline.js';
import {
  BranchAccessGuard,
  PermissionsGuard,
  RequireBranchScope,
  RequirePermissions,
  TenantContextGuard,
  type TenantRequest,
} from '../tenant/tenant.guards.js';
import { MigrationService } from './migration.service.js';

@Controller('app/branches/:branchId/migrations')
@UseGuards(TenantContextGuard, PermissionsGuard, BranchAccessGuard)
@RequireBranchScope()
@RequirePermissions('settings.manage')
export class MigrationController {
  constructor(private readonly migrationService: MigrationService) {}

  @Post('pairing-token')
  createPairingSession(
    @Req() req: TenantRequest,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(createMigrationPairingSchema)) dto: CreateMigrationPairingInput,
  ) {
    const profile = req.tenantProfile!;
    return this.migrationService.createPairingSession(
      { organizationId: profile.organizationId, branchId, userId: profile.userId },
      dto,
    );
  }

  @Get()
  listSessions(@Req() req: TenantRequest) {
    return this.migrationService.listSessions(req.tenantProfile!.organizationId);
  }

  @Get(':sessionId/reconciliation')
  getReconciliation(
    @Req() req: TenantRequest,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    return this.migrationService.getReconciliation(req.tenantProfile!.organizationId, sessionId);
  }

  @Post(':sessionId/chunks')
  stageChunkFromAdmin(
    @Req() req: TenantRequest,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body(new ZodValidationPipe(uploadMigrationChunkSchema)) dto: UploadMigrationChunkInput,
  ) {
    return this.migrationService.stageChunkFromAdmin(
      req.tenantProfile!.organizationId,
      sessionId,
      dto,
    );
  }

  @Post(':sessionId/preview')
  finalizePreviewFromAdmin(
    @Req() req: TenantRequest,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body(new ZodValidationPipe(finalizeMigrationPreviewSchema)) dto: FinalizeMigrationPreviewInput,
  ) {
    return this.migrationService.finalizePreviewFromAdmin(
      req.tenantProfile!.organizationId,
      sessionId,
      dto,
    );
  }

  @Post(':sessionId/commit')
  commitMigration(
    @Req() req: TenantRequest,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    const profile = req.tenantProfile!;
    return this.migrationService.commitMigration(
      { organizationId: profile.organizationId, branchId, userId: profile.userId },
      sessionId,
    );
  }

  @Post(':sessionId/rollback')
  rollbackMigration(
    @Req() req: TenantRequest,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ) {
    const profile = req.tenantProfile!;
    return this.migrationService.rollbackMigration(
      { organizationId: profile.organizationId, branchId, userId: profile.userId },
      sessionId,
    );
  }
}
