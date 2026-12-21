import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module.js';
import { LlmRouterService } from './llm-router.service.js';
import { DiseaseReferenceService } from './disease-reference.service.js';
import { SmartBiService } from './smart-bi.service.js';
import { AiAssistantService } from './ai-assistant.service.js';
import { AiController } from './ai.controller.js';

@Module({
  imports: [TenantModule],
  controllers: [AiController],
  providers: [LlmRouterService, DiseaseReferenceService, SmartBiService, AiAssistantService],
  exports: [LlmRouterService, DiseaseReferenceService, SmartBiService, AiAssistantService],
})
export class AiModule {}
