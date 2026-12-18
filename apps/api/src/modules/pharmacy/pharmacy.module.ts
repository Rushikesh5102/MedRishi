import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module.js';
import { AccountingService } from './accounting.service.js';
import { InventoryService } from './inventory.service.js';
import { InventoryController } from './inventory.controller.js';
import { PurchasesCustomersService } from './purchases-customers.service.js';
import { PurchasesCustomersController } from './purchases-customers.controller.js';
import { PosService } from './pos.service.js';
import { PosController } from './pos.controller.js';
import { ComplianceAccountingController } from './compliance-accounting.controller.js';

@Module({
  imports: [TenantModule],
  controllers: [
    InventoryController,
    PurchasesCustomersController,
    PosController,
    ComplianceAccountingController,
  ],
  providers: [AccountingService, InventoryService, PurchasesCustomersService, PosService],
  exports: [PurchasesCustomersService, AccountingService],
})
export class PharmacyModule {}
