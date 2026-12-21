import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  bulkImportCatalogSchema,
  fetchPublicCatalogSchema,
  reviewCatalogCandidateSchema,
  submitCatalogCandidateSchema,
  type ReviewCatalogCandidateInput,
  type SubmitCatalogCandidateInput,
} from '@medrishi/validation';
import { z } from 'zod';
import { ZodValidationPipe } from '../../common/http-pipeline.js';
import {
  PlatformJwtGuard,
  PlatformRoleGuard,
  RequirePlatformRoles,
  type PlatformRequest,
} from '../platform/platform.guards.js';
import { CatalogService } from './catalog.service.js';
import { OpenDrugDataService } from './open-drug-data.service.js';

const regulatoryUpdateSchema = z.object({
  isBanned: z.boolean(),
  banNotificationRef: z.string().trim().max(200).optional(),
  scheduleClass: z.enum(['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1']).optional(),
});

@Controller('platform/catalog')
@UseGuards(PlatformJwtGuard, PlatformRoleGuard)
export class PlatformCatalogController {
  constructor(
    private readonly catalogService: CatalogService,
    private readonly openDrugData: OpenDrugDataService,
  ) {}

  private extractMeta(req: PlatformRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  @Get('providers')
  getProviders() {
    return this.catalogService.getProviderStatus();
  }

  @Get('stats')
  getCatalogStats() {
    return this.catalogService.getCatalogStats();
  }

  @Get('packs')
  listPacks(@Query('search') search: string | undefined) {
    return this.catalogService.listVerifiedPacks(search);
  }

  @Get('candidates')
  listCandidates(@Query('status') status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | undefined) {
    return this.catalogService.listCandidates(status);
  }

  @Post('candidates')
  @RequirePlatformRoles('SUPER_ADMIN', 'CATALOG_CURATOR', 'PLATFORM_ENGINEER')
  submitCandidate(
    @Body(new ZodValidationPipe(submitCatalogCandidateSchema)) body: SubmitCatalogCandidateInput,
    @Req() req: PlatformRequest,
  ) {
    return this.catalogService.submitCandidate(body, req.platformUser!.sub, this.extractMeta(req));
  }

  @Post('fetch-public')
  @RequirePlatformRoles('SUPER_ADMIN', 'CATALOG_CURATOR', 'PLATFORM_ENGINEER')
  fetchPublicCatalog(
    @Body(new ZodValidationPipe(fetchPublicCatalogSchema)) body: z.infer<typeof fetchPublicCatalogSchema>,
    @Req() req: PlatformRequest,
  ) {
    return this.openDrugData.fetchFromPublicApi(
      body.provider,
      body.query,
      body.limit,
      req.platformUser!.sub,
      this.extractMeta(req),
    );
  }

  @Post('bulk-import')
  @RequirePlatformRoles('SUPER_ADMIN', 'CATALOG_CURATOR', 'PLATFORM_ENGINEER')
  bulkImportCatalog(
    @Body(new ZodValidationPipe(bulkImportCatalogSchema)) body: z.infer<typeof bulkImportCatalogSchema>,
    @Req() req: PlatformRequest,
  ) {
    return this.openDrugData.bulkImport(
      body.sourceName,
      body.records,
      body.sourceUrl,
      req.platformUser!.sub,
      this.extractMeta(req),
    );
  }

  @Post('candidates/:id/review')
  @RequirePlatformRoles('SUPER_ADMIN', 'CATALOG_CURATOR')
  reviewCandidate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reviewCatalogCandidateSchema)) body: ReviewCatalogCandidateInput,
    @Req() req: PlatformRequest,
  ) {
    return this.catalogService.reviewCandidate(id, body, req.platformUser!.sub, this.extractMeta(req));
  }

  @Patch('products/:id/regulatory')
  @RequirePlatformRoles('SUPER_ADMIN', 'CATALOG_CURATOR')
  updateRegulatory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(regulatoryUpdateSchema)) body: z.infer<typeof regulatoryUpdateSchema>,
    @Req() req: PlatformRequest,
  ) {
    return this.catalogService.updateProductRegulatoryStatus(
      id,
      body,
      req.platformUser!.sub,
      this.extractMeta(req),
    );
  }
}
