import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import {
  BranchAccessGuard,
  PermissionsGuard,
  RequirePermissions,
  TenantContextGuard,
  type TenantRequest,
} from '../tenant/tenant.guards.js';
import { AccountingService } from './accounting.service.js';

@Controller('app')
@UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
export class ComplianceAccountingController {
  constructor(private readonly accounting: AccountingService) {}

  @Get('compliance/registers')
  @RequirePermissions('audit.view')
  listStatutoryRegisters(
    @Query('type') type: 'SCHEDULE_H1' | 'SCHEDULE_X' | 'NDPS' | undefined,
    @Req() req: TenantRequest,
  ) {
    return this.accounting.listStatutoryRegisters(req.tenantProfile!.organizationId, {
      branchId: req.activeBranchId,
      type,
    });
  }

  @Get('accounting/trial-balance')
  @RequirePermissions('reports.view')
  getTrialBalance(@Req() req: TenantRequest) {
    return this.accounting.getTrialBalance(req.tenantProfile!.organizationId);
  }

  @Get('accounting/financial-statements')
  @RequirePermissions('reports.view')
  getFinancialStatements(@Req() req: TenantRequest) {
    return this.accounting.getFinancialStatements(req.tenantProfile!.organizationId);
  }

  @Get('accounting/journals')
  @RequirePermissions('reports.view')
  listJournals(@Req() req: TenantRequest) {
    return this.accounting.listJournalEntries(req.tenantProfile!.organizationId);
  }

  @Get('gst/summary')
  @RequirePermissions('reports.view')
  getGstSummary(@Req() req: TenantRequest) {
    return this.accounting.getGstSummary(req.tenantProfile!.organizationId, req.activeBranchId);
  }
}
