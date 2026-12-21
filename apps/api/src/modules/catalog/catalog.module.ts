import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module.js';
import { CatalogService } from './catalog.service.js';
import { OpenDrugDataService } from './open-drug-data.service.js';
import { PlatformCatalogController } from './platform-catalog.controller.js';
import { MedicineIntelligenceService } from './medicine-intelligence.service.js';
import { MedicineIntelligenceController } from './medicine-intelligence.controller.js';

@Module({
  imports: [TenantModule],
  controllers: [PlatformCatalogController, MedicineIntelligenceController],
  providers: [CatalogService, OpenDrugDataService, MedicineIntelligenceService],
})
export class CatalogModule {}
