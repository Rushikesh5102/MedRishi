import { Body, Controller, Headers, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  finalizeMigrationPreviewSchema,
  pairMigrationAgentSchema,
  uploadMigrationChunkSchema,
  type FinalizeMigrationPreviewInput,
  type PairMigrationAgentInput,
  type UploadMigrationChunkInput,
} from '@medrishi/validation';
import { ZodValidationPipe } from '../../common/http-pipeline.js';
import { MigrationService } from './migration.service.js';

@Controller('migration-agent')
export class MigrationAgentController {
  constructor(private readonly migrationService: MigrationService) {}

  private extractBearer(authHeader?: string): string {
    if (!authHeader?.startsWith('Bearer ')) return '';
    return authHeader.slice(7).trim();
  }

  @Post('pair')
  pair(@Body(new ZodValidationPipe(pairMigrationAgentSchema)) dto: PairMigrationAgentInput) {
    return this.migrationService.pairAgent(dto);
  }

  @Post('sessions/:sessionId/chunks')
  uploadChunk(
    @Headers('authorization') authHeader: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body(new ZodValidationPipe(uploadMigrationChunkSchema)) dto: UploadMigrationChunkInput,
  ) {
    return this.migrationService.uploadChunk(this.extractBearer(authHeader), sessionId, dto);
  }

  @Post('sessions/:sessionId/preview')
  finalizePreview(
    @Headers('authorization') authHeader: string | undefined,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body(new ZodValidationPipe(finalizeMigrationPreviewSchema)) dto: FinalizeMigrationPreviewInput,
  ) {
    return this.migrationService.finalizePreview(this.extractBearer(authHeader), sessionId, dto);
  }
}
