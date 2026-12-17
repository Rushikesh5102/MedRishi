import {
  Body,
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
  createBranchLicenseSchema,
  createPosTerminalSchema,
  createStockTransferSchema,
  createTenantMedicineSchema,
  stockAdjustmentSchema,
  type CreateBranchLicenseInput,
  type CreatePosTerminalInput,
  type CreateStockTransferInput,
  type CreateTenantMedicineInput,
  type StockAdjustmentInput,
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
import { InventoryService } from './inventory.service.js';

@Controller('app')
@UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  private extractMeta(req: TenantRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  @Get('branches/:branchId/licenses')
  @RequireBranchScope()
  listLicenses(@Param('branchId', ParseUUIDPipe) branchId: string, @Req() req: TenantRequest) {
    return this.inventoryService.listBranchLicenses(req.tenantProfile!.organizationId, branchId);
  }

  @Post('branches/:branchId/licenses')
  @RequireBranchScope()
  @RequirePermissions('branches.manage')
  addLicense(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(createBranchLicenseSchema)) body: CreateBranchLicenseInput,
    @Req() req: TenantRequest,
  ) {
    return this.inventoryService.addBranchLicense(req.tenantProfile!, branchId, body, this.extractMeta(req));
  }

  @Get('branches/:branchId/terminals')
  @RequireBranchScope()
  listTerminals(@Param('branchId', ParseUUIDPipe) branchId: string, @Req() req: TenantRequest) {
    return this.inventoryService.listTerminals(req.tenantProfile!.organizationId, branchId);
  }

  @Post('branches/:branchId/terminals')
  @RequireBranchScope()
  @RequirePermissions('branches.manage')
  createTerminal(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body(new ZodValidationPipe(createPosTerminalSchema)) body: CreatePosTerminalInput,
    @Req() req: TenantRequest,
  ) {
    return this.inventoryService.createTerminal(req.tenantProfile!, branchId, body, this.extractMeta(req));
  }

  @Get('medicines')
  @RequirePermissions('medicine.view')
  listMedicines(@Query('search') search: string | undefined, @Req() req: TenantRequest) {
    return this.inventoryService.listMedicines(req.tenantProfile!.organizationId, req.activeBranchId, search);
  }

  @Post('medicines')
  @RequirePermissions('medicine.create')
  createMedicine(
    @Body(new ZodValidationPipe(createTenantMedicineSchema)) body: CreateTenantMedicineInput,
    @Req() req: TenantRequest,
  ) {
    return this.inventoryService.createMedicine(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Get('inventory/batches')
  @RequireBranchScope()
  @RequirePermissions('inventory.view')
  listBatches(
    @Query('filter') filter: 'expiring' | 'expired' | 'low' | undefined,
    @Req() req: TenantRequest,
  ) {
    return this.inventoryService.listBatches(req.tenantProfile!.organizationId, req.activeBranchId!, filter);
  }

  @Get('inventory/movements')
  @RequireBranchScope()
  @RequirePermissions('inventory.view')
  listMovements(@Req() req: TenantRequest) {
    return this.inventoryService.listMovements(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Post('inventory/adjustments')
  @RequireBranchScope()
  @RequirePermissions('inventory.adjust')
  adjustStock(
    @Body(new ZodValidationPipe(stockAdjustmentSchema)) body: StockAdjustmentInput,
    @Req() req: TenantRequest,
  ) {
    return this.inventoryService.adjustStock(req.tenantProfile!, req.activeBranchId!, body, this.extractMeta(req));
  }

  @Get('inventory/transfers')
  @RequireBranchScope()
  @RequirePermissions('inventory.view')
  listTransfers(@Req() req: TenantRequest) {
    return this.inventoryService.listTransfers(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Post('inventory/transfers')
  @RequireBranchScope()
  @RequirePermissions('inventory.transfer')
  createTransfer(
    @Body(new ZodValidationPipe(createStockTransferSchema)) body: CreateStockTransferInput,
    @Req() req: TenantRequest,
  ) {
    return this.inventoryService.createTransfer(req.tenantProfile!, req.activeBranchId!, body, this.extractMeta(req));
  }

  @Post('inventory/transfers/:id/receive')
  @RequireBranchScope()
  @RequirePermissions('inventory.transfer')
  receiveTransfer(@Param('id', ParseUUIDPipe) id: string, @Req() req: TenantRequest) {
    return this.inventoryService.receiveTransfer(req.tenantProfile!, req.activeBranchId!, id, this.extractMeta(req));
  }
}
