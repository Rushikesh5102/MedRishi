import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  createPosInvoiceSchema,
  createSalesReturnSchema,
  posSyncBatchSchema,
  type CreatePosInvoiceInput,
  type CreateSalesReturnInput,
  type PosSyncBatchInput,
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
import { PosService } from './pos.service.js';

@Controller('app/pos')
@UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
export class PosController {
  constructor(private readonly posService: PosService) {}

  private extractMeta(req: TenantRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  @Get('snapshot')
  @RequireBranchScope()
  @RequirePermissions('sales.create')
  getSnapshot(@Req() req: TenantRequest) {
    return this.posService.getBranchSnapshot(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Get('invoices')
  @RequireBranchScope()
  @RequirePermissions('sales.view')
  listInvoices(@Req() req: TenantRequest) {
    return this.posService.listInvoices(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Get('invoices/:id')
  @RequirePermissions('sales.view')
  getInvoice(@Param('id', ParseUUIDPipe) id: string, @Req() req: TenantRequest) {
    return this.posService.getInvoice(req.tenantProfile!.organizationId, id);
  }

  @Post('invoices')
  @RequireBranchScope()
  @RequirePermissions('sales.create')
  createInvoice(
    @Body(new ZodValidationPipe(createPosInvoiceSchema)) body: CreatePosInvoiceInput,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: TenantRequest,
  ) {
    return this.posService.createInvoice(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      idempotencyKey,
      this.extractMeta(req),
    );
  }

  @Post('sync')
  @RequireBranchScope()
  @RequirePermissions('sales.create')
  syncOfflineBatch(
    @Body(new ZodValidationPipe(posSyncBatchSchema)) body: PosSyncBatchInput,
    @Req() req: TenantRequest,
  ) {
    return this.posService.syncOfflineBatch(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      this.extractMeta(req),
    );
  }

  @Post('returns')
  @RequireBranchScope()
  @RequirePermissions('sales.cancel')
  createReturn(
    @Body(new ZodValidationPipe(createSalesReturnSchema)) body: CreateSalesReturnInput,
    @Req() req: TenantRequest,
  ) {
    return this.posService.createSalesReturn(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      this.extractMeta(req),
    );
  }
}
