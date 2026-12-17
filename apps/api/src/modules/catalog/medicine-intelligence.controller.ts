import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  BranchAccessGuard,
  PermissionsGuard,
  RequireBranchScope,
  RequirePermissions,
  TenantContextGuard,
  type TenantRequest,
} from '../tenant/tenant.guards.js';
import { MedicineIntelligenceService } from './medicine-intelligence.service.js';

@Controller('app/medicines/intelligence')
@UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
export class MedicineIntelligenceController {
  constructor(private readonly service: MedicineIntelligenceService) {}

  private extractMeta(req: TenantRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  @Get('search')
  @RequireBranchScope()
  @RequirePermissions('medicine.view')
  search(@Query('q') q: string, @Req() req: TenantRequest) {
    return this.service.searchIntelligence(req.tenantProfile!, req.activeBranchId!, q ?? '');
  }

  @Get('compare')
  @RequirePermissions('medicine.view')
  compare(@Query('packIds') packIds: string) {
    const ids = (packIds ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return this.service.comparePacks(ids);
  }

  @Post('import/:packId')
  @RequirePermissions('medicine.create')
  importPack(@Param('packId', ParseUUIDPipe) packId: string, @Req() req: TenantRequest) {
    return this.service.importPackToTenant(req.tenantProfile!, packId, this.extractMeta(req));
  }
}
