import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import {
  aiQuerySchema,
  forecastQuerySchema,
  type AiQueryInput,
  type ForecastQueryInput,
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
import { LlmRouterService } from './llm-router.service.js';
import { AiAssistantService } from './ai-assistant.service.js';
import { SmartBiService } from './smart-bi.service.js';
import { DiseaseReferenceService } from './disease-reference.service.js';

@Controller('app')
@UseGuards(TenantContextGuard, PermissionsGuard, BranchAccessGuard)
export class AiController {
  constructor(
    private readonly llmRouter: LlmRouterService,
    private readonly aiAssistant: AiAssistantService,
    private readonly smartBi: SmartBiService,
    private readonly diseaseReference: DiseaseReferenceService,
  ) {}

  @Get('ai/status')
  getAiProviderStatus() {
    return this.llmRouter.getProviderStatus();
  }

  @Get('ai/history')
  listAiHistory(@Req() req: TenantRequest) {
    return this.aiAssistant.listQueryHistory(req.tenantProfile!.organizationId);
  }

  @Post('branches/:branchId/ai/query')
  @RequireBranchScope()
  queryAssistant(
    @Req() req: TenantRequest,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(aiQuerySchema)) dto: AiQueryInput,
  ) {
    const profile = req.tenantProfile!;
    return this.aiAssistant.queryAssistant(
      {
        organizationId: profile.organizationId,
        branchId,
        userId: profile.userId,
        permissions: profile.permissions,
        allowedBranchIds: profile.allowedBranchIds,
      },
      { ...dto, branchId },
    );
  }

  @Get('branches/:branchId/analytics/bi')
  @RequireBranchScope()
  @RequirePermissions('reports.view')
  getSmartBiDashboard(
    @Req() req: TenantRequest,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Query(new ZodValidationPipe(forecastQuerySchema)) query: ForecastQueryInput,
  ) {
    return this.smartBi.getSmartBiDashboard(
      req.tenantProfile!.organizationId,
      branchId,
      query.lookbackDays,
      query.horizonDays,
    );
  }

  @Get('conditions')
  searchConditions(@Query('q') q?: string, @Query('category') category?: string) {
    return this.diseaseReference.searchConditions(q, category);
  }

  @Get('conditions/:slug')
  getConditionBySlug(@Param('slug') slug: string) {
    return this.diseaseReference.getConditionBySlug(slug);
  }
}
