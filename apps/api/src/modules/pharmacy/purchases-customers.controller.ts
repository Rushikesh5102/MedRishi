import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  createCustomerSchema,
  createGrnSchema,
  createPurchaseOrderSchema,
  createPurchaseReturnSchema,
  createSupplierSchema,
  supplierPaymentSchema,
  updateCustomerConsentSchema,
  type CreateCustomerInput,
  type CreateGrnInput,
  type CreatePurchaseOrderInput,
  type CreatePurchaseReturnInput,
  type CreateSupplierInput,
  type SupplierPaymentInput,
  type UpdateCustomerConsentInput,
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
import { PurchasesCustomersService } from './purchases-customers.service.js';

@Controller('app')
@UseGuards(TenantContextGuard, BranchAccessGuard, PermissionsGuard)
export class PurchasesCustomersController {
  constructor(private readonly service: PurchasesCustomersService) {}

  private extractMeta(req: TenantRequest) {
    return {
      correlationId: req.correlationId ?? 'unknown',
      ipAddress: req.ip,
      userAgent: req.header('user-agent'),
    };
  }

  @Get('suppliers')
  @RequirePermissions('purchase.view')
  listSuppliers(@Req() req: TenantRequest) {
    return this.service.listSuppliers(req.tenantProfile!.organizationId);
  }

  @Post('suppliers')
  @RequirePermissions('purchase.create')
  createSupplier(
    @Body(new ZodValidationPipe(createSupplierSchema)) body: CreateSupplierInput,
    @Req() req: TenantRequest,
  ) {
    return this.service.createSupplier(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Post('suppliers/:id/payments')
  @RequireBranchScope()
  @RequirePermissions('purchase.approve')
  recordSupplierPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(supplierPaymentSchema)) body: SupplierPaymentInput,
    @Req() req: TenantRequest,
  ) {
    return this.service.recordSupplierPayment(
      req.tenantProfile!,
      req.activeBranchId!,
      id,
      body,
      this.extractMeta(req),
    );
  }

  @Get('purchases/orders')
  @RequireBranchScope()
  @RequirePermissions('purchase.view')
  listOrders(@Req() req: TenantRequest) {
    return this.service.listPurchaseOrders(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Post('purchases/orders')
  @RequireBranchScope()
  @RequirePermissions('purchase.create')
  createOrder(
    @Body(new ZodValidationPipe(createPurchaseOrderSchema)) body: CreatePurchaseOrderInput,
    @Req() req: TenantRequest,
  ) {
    return this.service.createPurchaseOrder(req.tenantProfile!, req.activeBranchId!, body, this.extractMeta(req));
  }

  @Get('purchases/grns')
  @RequireBranchScope()
  @RequirePermissions('purchase.view')
  listGrns(@Req() req: TenantRequest) {
    return this.service.listGrns(req.tenantProfile!.organizationId, req.activeBranchId!);
  }

  @Post('purchases/grns')
  @RequireBranchScope()
  @RequirePermissions('purchase.approve')
  createGrn(
    @Body(new ZodValidationPipe(createGrnSchema)) body: CreateGrnInput,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
    @Req() req: TenantRequest,
  ) {
    return this.service.createGrn(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      idempotencyKey,
      this.extractMeta(req),
    );
  }

  @Post('purchases/returns')
  @RequireBranchScope()
  @RequirePermissions('purchase.approve')
  createPurchaseReturn(
    @Body(new ZodValidationPipe(createPurchaseReturnSchema)) body: CreatePurchaseReturnInput,
    @Req() req: TenantRequest,
  ) {
    return this.service.createPurchaseReturn(
      req.tenantProfile!,
      req.activeBranchId!,
      body,
      this.extractMeta(req),
    );
  }

  @Get('customers')
  @RequirePermissions('sales.view')
  listCustomers(@Query('search') search: string | undefined, @Req() req: TenantRequest) {
    return this.service.listCustomers(req.tenantProfile!.organizationId, search);
  }

  @Post('customers')
  @RequirePermissions('sales.create')
  createCustomer(
    @Body(new ZodValidationPipe(createCustomerSchema)) body: CreateCustomerInput,
    @Req() req: TenantRequest,
  ) {
    return this.service.createCustomer(req.tenantProfile!, body, this.extractMeta(req));
  }

  @Patch('customers/:id/consent')
  @RequirePermissions('sales.create')
  updateConsent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCustomerConsentSchema)) body: UpdateCustomerConsentInput,
    @Req() req: TenantRequest,
  ) {
    return this.service.updateCustomerConsent(req.tenantProfile!, id, body, this.extractMeta(req));
  }
}
