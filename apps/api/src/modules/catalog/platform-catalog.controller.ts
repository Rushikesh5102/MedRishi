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

const regulatoryUpdateSchema = z.object({
  isBanned: z.boolean(),
  banNotificationRef: z.string().trim().max(200).optional(),
  scheduleClass: z.enum(['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1']).optional(),
});

@Controller('platform/catalog')
@UseGuards(PlatformJwtGuard, PlatformRoleGuard)
export class PlatformCatalogController {
  constructor(private readonly catalogService: CatalogService) {}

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
