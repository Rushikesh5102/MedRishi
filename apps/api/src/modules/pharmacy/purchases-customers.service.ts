import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  calculateEffectivePurchaseUnitCost,
  generateUuidV7,
  roundMoney,
} from '@medrishi/shared';
import type { TenantSessionProfile } from '@medrishi/types';
import type {
  CreateCustomerInput,
  CreateGrnInput,
  CreatePurchaseOrderInput,
  CreatePurchaseReturnInput,
  CreateSupplierInput,
  SupplierPaymentInput,
  UpdateCustomerConsentInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';
import { AccountingService } from './accounting.service.js';

@Injectable()
export class PurchasesCustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
    private readonly accounting: AccountingService,
  ) {}

  // --- SUPPLIERS ---

  async listSuppliers(organizationId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const rows = await tx.supplier.findMany({
        where: { organizationId },
        orderBy: { name: 'asc' },
      });
      return rows.map((s) => ({ ...s, outstandingBalance: Number(s.outstandingBalance) }));
    });
  }

  async createSupplier(profile: TenantSessionProfile, input: CreateSupplierInput, meta: RequestMeta) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const supplier = await tx.supplier.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          name: input.name,
          gstin: input.gstin ?? null,
          drugLicenseNo: input.drugLicenseNo ?? null,
          phone: input.phone ?? null,
          email: input.email ?? null,
          address: input.address ?? null,
          stateCode: input.stateCode,
          paymentTermsDays: input.paymentTermsDays,
        },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'SUPPLIER_CREATED',
          resourceType: 'supplier',
          resourceId: supplier.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { name: supplier.name, gstin: supplier.gstin },
        },
        tx,
      );
      return { ...supplier, outstandingBalance: Number(supplier.outstandingBalance) };
    });
  }

  async recordSupplierPayment(
    profile: TenantSessionProfile,
    branchId: string,
    supplierId: string,
    input: SupplierPaymentInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const supplier = await tx.supplier.findFirst({
        where: { id: supplierId, organizationId: profile.organizationId },
      });
      if (!supplier) {
        throw new NotFoundException({ code: 'SUPPLIER_NOT_FOUND', message: 'Supplier not found' });
      }
      const nextBalance = roundMoney(Math.max(0, Number(supplier.outstandingBalance) - input.amount));

      const payment = await tx.supplierPayment.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          supplierId,
          amount: input.amount,
          paymentMode: input.paymentMode,
          referenceNo: input.referenceNo ?? null,
          notes: input.notes ?? null,
          actorUserId: profile.userId,
        },
      });

      await tx.supplier.update({
        where: { id: supplierId },
        data: { outstandingBalance: nextBalance },
      });

      const creditAccount = input.paymentMode === 'CASH' ? '1000' : '1010';
      await this.accounting.postJournalEntry(tx, {
        organizationId: profile.organizationId,
        branchId,
        referenceType: 'SUPPLIER_PAYMENT',
        referenceId: payment.id,
        description: `Payment to supplier ${supplier.name} (${input.paymentMode})`,
        actorUserId: profile.userId,
        lines: [
          { accountCode: '2000', debit: input.amount, credit: 0 },
          { accountCode: creditAccount, debit: 0, credit: input.amount },
        ],
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'SUPPLIER_PAYMENT_RECORDED',
          resourceType: 'supplier_payment',
          resourceId: payment.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { supplierId, amount: input.amount, paymentMode: input.paymentMode },
        },
        tx,
      );

      return { ...payment, amount: Number(payment.amount), newOutstandingBalance: nextBalance };
    });
  }

  // --- PURCHASE ORDERS & GRN ---

  async listPurchaseOrders(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const orders = await tx.purchaseOrder.findMany({
        where: { organizationId, branchId },
        include: {
          supplier: { select: { name: true } },
          items: { include: { medicine: { select: { brandName: true, localSku: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return orders.map((o) => ({
        ...o,
        items: o.items.map((i) => ({ ...i, expectedUnitRate: Number(i.expectedUnitRate) })),
      }));
    });
  }

  async createPurchaseOrder(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreatePurchaseOrderInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const supplier = await tx.supplier.findFirst({
        where: { id: input.supplierId, organizationId: profile.organizationId },
      });
      if (!supplier) {
        throw new NotFoundException({ code: 'SUPPLIER_NOT_FOUND', message: 'Supplier not found' });
      }
      const poId = generateUuidV7();
      const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;

      await tx.purchaseOrder.create({
        data: {
          id: poId,
          organizationId: profile.organizationId,
          branchId,
          supplierId: input.supplierId,
          poNumber,
          status: 'OPEN',
          expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
          notes: input.notes ?? null,
          createdById: profile.userId,
        },
      });

      await tx.purchaseOrderItem.createMany({
        data: input.items.map((item) => ({
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          purchaseOrderId: poId,
          tenantMedicineId: item.tenantMedicineId,
          orderedQtyUnits: item.orderedQtyUnits,
          expectedUnitRate: item.expectedUnitRate,
        })),
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'PURCHASE_ORDER_CREATED',
          resourceType: 'purchase_order',
          resourceId: poId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { poNumber, supplierId: input.supplierId },
        },
        tx,
      );

      return tx.purchaseOrder.findUniqueOrThrow({ where: { id: poId }, include: { items: true } });
    });
  }

  async listGrns(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const grns = await tx.goodsReceiptNote.findMany({
        where: { organizationId, branchId },
        include: {
          supplier: { select: { name: true, gstin: true } },
          items: { include: { medicine: { select: { brandName: true, localSku: true } } } },
        },
        orderBy: { receivedAt: 'desc' },
        take: 100,
      });
      return grns.map((g) => ({
        ...g,
        subtotalTaxable: Number(g.subtotalTaxable),
        gstTotal: Number(g.gstTotal),
        netTotal: Number(g.netTotal),
        items: g.items.map((i) => ({
          ...i,
          purchaseRatePerUnit: Number(i.purchaseRatePerUnit),
          effectiveUnitCost: Number(i.effectiveUnitCost),
          mrpPerUnit: Number(i.mrpPerUnit),
          discountPct: Number(i.discountPct),
          gstRate: Number(i.gstRate),
          taxableAmount: Number(i.taxableAmount),
          gstAmount: Number(i.gstAmount),
          netLineTotal: Number(i.netLineTotal),
        })),
      }));
    });
  }

  async createGrn(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreateGrnInput,
    idempotencyKey: string | undefined,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      if (idempotencyKey) {
        const existingKey = await tx.idempotencyKey.findUnique({
          where: {
            organizationId_scope_key: {
              organizationId: profile.organizationId,
              scope: 'PURCHASE_GRN',
              key: idempotencyKey,
            },
          },
        });
        if (existingKey) {
          return existingKey.responseJson;
        }
      }

      const supplier = await tx.supplier.findFirst({
        where: { id: input.supplierId, organizationId: profile.organizationId },
      });
      if (!supplier) {
        throw new NotFoundException({ code: 'SUPPLIER_NOT_FOUND', message: 'Supplier not found' });
      }

      const grnId = generateUuidV7();
      const grnNumber = `GRN-${Date.now().toString(36).toUpperCase()}`;
      let subtotalTaxable = 0;
      let gstTotal = 0;
      let netTotal = 0;

      await tx.goodsReceiptNote.create({
        data: {
          id: grnId,
          organizationId: profile.organizationId,
          branchId,
          supplierId: input.supplierId,
          purchaseOrderId: input.purchaseOrderId ?? null,
          grnNumber,
          supplierInvoiceNo: input.supplierInvoiceNo,
          supplierInvoiceDate: new Date(input.supplierInvoiceDate),
          subtotalTaxable: 0,
          gstTotal: 0,
          netTotal: 0,
          receivedById: profile.userId,
        },
      });

      for (const line of input.items) {
        const med = await tx.tenantMedicine.findFirst({
          where: { id: line.tenantMedicineId, organizationId: profile.organizationId },
        });
        if (!med) {
          throw new NotFoundException({
            code: 'MEDICINE_NOT_FOUND',
            message: `Medicine ${line.tenantMedicineId} not found`,
          });
        }

        const calc = calculateEffectivePurchaseUnitCost({
          billedQtyUnits: line.billedQtyUnits,
          freeQtyUnits: line.freeQtyUnits,
          purchaseRatePerUnit: line.purchaseRatePerUnit,
          discountPct: line.discountPct,
          gstRate: line.gstRate,
        });
        const totalIncomingUnits = line.billedQtyUnits + line.freeQtyUnits;
        subtotalTaxable = roundMoney(subtotalTaxable + calc.taxableAmount);
        gstTotal = roundMoney(gstTotal + calc.gstAmount);
        netTotal = roundMoney(netTotal + calc.netLineTotal);

        const existingBatch = await tx.inventoryBatch.findUnique({
          where: {
            branchId_tenantMedicineId_batchNumber: {
              branchId,
              tenantMedicineId: line.tenantMedicineId,
              batchNumber: line.batchNumber,
            },
          },
        });

        let batchId: string;
        let nextQty: number;
        if (existingBatch) {
          batchId = existingBatch.id;
          nextQty = existingBatch.currentQtyUnits + totalIncomingUnits;
          await tx.inventoryBatch.update({
            where: { id: batchId },
            data: {
              currentQtyUnits: nextQty,
              mrp: line.mrpPerUnit,
              purchaseRate: calc.effectiveUnitCost,
              ...(line.ptrPerUnit !== undefined ? { ptr: line.ptrPerUnit } : {}),
            },
          });
        } else {
          batchId = generateUuidV7();
          nextQty = totalIncomingUnits;
          await tx.inventoryBatch.create({
            data: {
              id: batchId,
              organizationId: profile.organizationId,
              branchId,
              tenantMedicineId: line.tenantMedicineId,
              batchNumber: line.batchNumber,
              mfgDate: line.mfgDate ? new Date(line.mfgDate) : null,
              expiryDate: new Date(line.expiryDate),
              mrp: line.mrpPerUnit,
              purchaseRate: calc.effectiveUnitCost,
              ptr: line.ptrPerUnit ?? null,
              currentQtyUnits: nextQty,
            },
          });
        }

        await tx.grnItem.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            grnId,
            tenantMedicineId: line.tenantMedicineId,
            batchId,
            batchNumber: line.batchNumber,
            expiryDate: new Date(line.expiryDate),
            billedQtyUnits: line.billedQtyUnits,
            freeQtyUnits: line.freeQtyUnits,
            purchaseRatePerUnit: line.purchaseRatePerUnit,
            effectiveUnitCost: calc.effectiveUnitCost,
            mrpPerUnit: line.mrpPerUnit,
            discountPct: line.discountPct,
            gstRate: line.gstRate,
            taxableAmount: calc.taxableAmount,
            gstAmount: calc.gstAmount,
            netLineTotal: calc.netLineTotal,
          },
        });

        await tx.stockMovement.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            batchId,
            movementType: 'PURCHASE_GRN',
            qtyDeltaUnits: totalIncomingUnits,
            balanceAfterUnits: nextQty,
            unitCost: calc.effectiveUnitCost,
            referenceType: 'GRN',
            referenceId: grnId,
            actorUserId: profile.userId,
            clientIdempotencyKey: idempotencyKey ?? null,
          },
        });
      }

      const updatedGrn = await tx.goodsReceiptNote.update({
        where: { id: grnId },
        data: { subtotalTaxable, gstTotal, netTotal },
        include: { items: true },
      });

      await tx.supplier.update({
        where: { id: supplier.id },
        data: { outstandingBalance: roundMoney(Number(supplier.outstandingBalance) + netTotal) },
      });

      if (input.purchaseOrderId) {
        await tx.purchaseOrder.updateMany({
          where: { id: input.purchaseOrderId, organizationId: profile.organizationId },
          data: { status: 'RECEIVED' },
        });
      }

      await this.accounting.postJournalEntry(tx, {
        organizationId: profile.organizationId,
        branchId,
        referenceType: 'GRN',
        referenceId: grnId,
        description: `Purchase GRN ${grnNumber} (${supplier.name}, Inv ${input.supplierInvoiceNo})`,
        actorUserId: profile.userId,
        lines: [
          { accountCode: '1200', debit: subtotalTaxable, credit: 0 },
          { accountCode: '1300', debit: gstTotal, credit: 0 },
          { accountCode: '2000', debit: 0, credit: netTotal },
        ],
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'PURCHASE_GRN_POSTED',
          resourceType: 'grn',
          resourceId: grnId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { grnNumber, supplierInvoiceNo: input.supplierInvoiceNo, netTotal },
        },
        tx,
      );

      const response = {
        ...updatedGrn,
        subtotalTaxable: Number(updatedGrn.subtotalTaxable),
        gstTotal: Number(updatedGrn.gstTotal),
        netTotal: Number(updatedGrn.netTotal),
      };

      if (idempotencyKey) {
        await tx.idempotencyKey.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            scope: 'PURCHASE_GRN',
            key: idempotencyKey,
            responseJson: response,
          },
        });
      }

      return response;
    });
  }

  async createPurchaseReturn(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreatePurchaseReturnInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const grn = await tx.goodsReceiptNote.findFirst({
        where: {
          id: input.grnId,
          organizationId: profile.organizationId,
          branchId,
          supplierId: input.supplierId,
        },
        include: { items: true, supplier: { select: { name: true, outstandingBalance: true } } },
      });
      if (!grn) {
        throw new NotFoundException({ code: 'GRN_NOT_FOUND', message: 'GRN not found for supplier in active branch' });
      }

      const debitNoteNo = `DN-${Date.now().toString(36).toUpperCase()}`;
      let taxableTotal = 0;
      let gstTotal = 0;

      for (const reqItem of input.items) {
        const grnItem = grn.items.find(
          (g) => g.tenantMedicineId === reqItem.tenantMedicineId && g.batchNumber === reqItem.batchNumber,
        );
        if (!grnItem) {
          throw new NotFoundException({
            code: 'GRN_ITEM_NOT_FOUND',
            message: `Batch ${reqItem.batchNumber} was not received under GRN ${grn.grnNumber}`,
          });
        }
        if (reqItem.returnQtyUnits > grnItem.billedQtyUnits + grnItem.freeQtyUnits) {
          throw new BadRequestException({
            code: 'PURCHASE_RETURN_EXCEEDS_GRN',
            message: `Return qty ${reqItem.returnQtyUnits} exceeds received qty for batch ${reqItem.batchNumber}`,
          });
        }

        const locked = await tx.$queryRaw<Array<{ id: string; current_qty_units: number }>>`
          SELECT id, current_qty_units FROM tenant.inventory_batches
          WHERE organization_id = ${profile.organizationId}::uuid
            AND branch_id = ${branchId}::uuid
            AND tenant_medicine_id = ${reqItem.tenantMedicineId}::uuid
            AND batch_number = ${reqItem.batchNumber}
          FOR UPDATE
        `;
        const batch = locked[0];
        if (!batch) {
          throw new NotFoundException({ code: 'BATCH_NOT_FOUND', message: `Batch ${reqItem.batchNumber} not found` });
        }
        if (batch.current_qty_units < reqItem.returnQtyUnits) {
          throw new ConflictException({
            code: 'INSUFFICIENT_BATCH_STOCK',
            message: `Only ${batch.current_qty_units} units available in batch ${reqItem.batchNumber}`,
          });
        }

        const nextQty = batch.current_qty_units - reqItem.returnQtyUnits;
        await tx.inventoryBatch.update({ where: { id: batch.id }, data: { currentQtyUnits: nextQty } });

        const unitCost = Number(grnItem.effectiveUnitCost);
        const lineTaxable = roundMoney(unitCost * reqItem.returnQtyUnits);
        const lineGst = roundMoney(lineTaxable * (Number(grnItem.gstRate) / 100));
        taxableTotal = roundMoney(taxableTotal + lineTaxable);
        gstTotal = roundMoney(gstTotal + lineGst);

        await tx.stockMovement.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            batchId: batch.id,
            movementType: 'PURCHASE_RETURN',
            qtyDeltaUnits: -reqItem.returnQtyUnits,
            balanceAfterUnits: nextQty,
            unitCost,
            referenceType: 'PURCHASE_RETURN',
            referenceId: grn.id,
            reasonCode: `[${reqItem.reasonCode}] ${input.reason}`.slice(0, 120),
            actorUserId: profile.userId,
          },
        });
      }

      const debitNoteTotal = roundMoney(taxableTotal + gstTotal);
      const nextPayable = roundMoney(Math.max(0, Number(grn.supplier.outstandingBalance) - debitNoteTotal));
      await tx.supplier.update({
        where: { id: input.supplierId },
        data: { outstandingBalance: nextPayable },
      });

      await this.accounting.postJournalEntry(tx, {
        organizationId: profile.organizationId,
        branchId,
        referenceType: 'PURCHASE_RETURN',
        referenceId: grn.id,
        description: `Supplier Debit Note ${debitNoteNo} against GRN ${grn.grnNumber} (${grn.supplier.name})`,
        actorUserId: profile.userId,
        lines: [
          { accountCode: '2000', debit: debitNoteTotal, credit: 0 },
          { accountCode: '1200', debit: 0, credit: taxableTotal },
          { accountCode: '1300', debit: 0, credit: gstTotal },
        ],
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'PURCHASE_RETURN_POSTED',
          resourceType: 'grn',
          resourceId: grn.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { debitNoteNo, debitNoteTotal, itemCount: input.items.length },
        },
        tx,
      );

      return {
        debitNoteNo,
        grnId: grn.id,
        grnNumber: grn.grnNumber,
        taxableTotal,
        gstTotal,
        debitNoteTotal,
        newSupplierBalance: nextPayable,
      };
    });
  }

  // --- CUSTOMERS (DPDP-AWARE) ---

  async listCustomers(organizationId: string, search?: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const phoneHash =
        search && /^[6-9][0-9]{9}$/.test(search.trim()) ? this.crypto.sha256Hex(search.trim()) : undefined;

      const customers = await tx.customer.findMany({
        where: {
          organizationId,
          ...(search
            ? phoneHash
              ? { phoneHash }
              : { fullName: { contains: search, mode: 'insensitive' } }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      return customers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        phoneMasked: this.maskPhone(this.crypto.decryptField(c.phoneEncrypted)),
        address: c.address,
        allergies: c.allergiesJson,
        dpdpTransactionalConsent: c.dpdpTransactionalConsent,
        dpdpMarketingConsent: c.dpdpMarketingConsent,
        consentTimestamp: c.consentTimestamp.toISOString(),
        consentNoticeVersion: c.consentNoticeVersion,
        outstandingBalance: Number(c.outstandingBalance),
      }));
    });
  }

  async createCustomer(profile: TenantSessionProfile, input: CreateCustomerInput, meta: RequestMeta) {
    const phoneHash = this.crypto.sha256Hex(input.phone);
    try {
      return await this.prisma.withTenant(profile.organizationId, async (tx) => {
        const customer = await tx.customer.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            fullName: input.fullName,
            phoneEncrypted: this.crypto.encryptField(input.phone),
            phoneHash,
            address: input.address ?? null,
            allergiesJson: input.allergies,
            dpdpTransactionalConsent: input.dpdpTransactionalConsent,
            dpdpMarketingConsent: input.dpdpMarketingConsent,
            consentNoticeVersion: input.consentNoticeVersion,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            action: 'CUSTOMER_CREATED',
            resourceType: 'customer',
            resourceId: customer.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: {
              dpdpTransactionalConsent: customer.dpdpTransactionalConsent,
              dpdpMarketingConsent: customer.dpdpMarketingConsent,
            },
          },
          tx,
        );
        return {
          id: customer.id,
          fullName: customer.fullName,
          phoneMasked: this.maskPhone(input.phone),
          dpdpTransactionalConsent: customer.dpdpTransactionalConsent,
          dpdpMarketingConsent: customer.dpdpMarketingConsent,
        };
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'CUSTOMER_EXISTS', message: 'Customer with this mobile number already exists' });
      }
      throw err;
    }
  }

  async updateCustomerConsent(
    profile: TenantSessionProfile,
    customerId: string,
    input: UpdateCustomerConsentInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const existing = await tx.customer.findFirst({
        where: { id: customerId, organizationId: profile.organizationId },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'CUSTOMER_NOT_FOUND', message: 'Customer not found' });
      }
      const updated = await tx.customer.update({
        where: { id: customerId },
        data: {
          dpdpTransactionalConsent: input.dpdpTransactionalConsent,
          dpdpMarketingConsent: input.dpdpMarketingConsent,
          consentNoticeVersion: input.consentNoticeVersion,
          consentTimestamp: new Date(),
        },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'CUSTOMER_DPDP_CONSENT_UPDATED',
          resourceType: 'customer',
          resourceId: customerId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: input,
        },
        tx,
      );
      return {
        id: updated.id,
        dpdpTransactionalConsent: updated.dpdpTransactionalConsent,
        dpdpMarketingConsent: updated.dpdpMarketingConsent,
        consentTimestamp: updated.consentTimestamp.toISOString(),
      };
    });
  }

  private maskPhone(phone: string): string {
    if (phone.length < 4) return '****';
    return `${'*'.repeat(phone.length - 4)}${phone.slice(-4)}`;
  }
}
