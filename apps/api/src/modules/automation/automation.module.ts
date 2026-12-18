import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module.js';
import { PharmacyModule } from '../pharmacy/pharmacy.module.js';
import { DocumentIntelligenceService } from './document-intelligence.service.js';
import { PrescriptionService } from './prescription.service.js';
import { IntegrationsService } from './integrations.service.js';
import { AutomationController } from './automation.controller.js';

@Module({
  imports: [TenantModule, PharmacyModule],
  controllers: [AutomationController],
  providers: [DocumentIntelligenceService, PrescriptionService, IntegrationsService],
})
export class AutomationModule {}
