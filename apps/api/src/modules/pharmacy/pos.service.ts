import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  allocateFefoBatches,
  calculateGstInclusiveLine,
  generateUuidV7,
  roundMoney,
} from '@medrishi/shared';
import type {
  LicenseFormType,
  MedicineScheduleClass,
  PosBranchSnapshot,
  TenantSessionProfile,
} from '@medrishi/types';
import type {
  CreatePosInvoiceInput,
  CreateSalesReturnInput,
  PosSyncBatchInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';
import { AccountingService } from './accounting.service.js';

interface LockedBatchRow {
  id: string;
  tenant_medicine_id: string;
  batch_number: string;
  expiry_date: Date;
  mrp: string;
  purchase_rate: string;
  current_qty_units: number;
  is_quarantined: boolean;
}

@Injectable()
export class PosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly accounting: AccountingService,
  ) {}

  async getBranchSnapshot(organizationId: string, branchId: string): Promise<PosBranchSnapshot> {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const today = new Date();
      const [branch, licenses, medicines, batches] = await Promise.all([
        tx.branch.findFirstOrThrow({ where: { id: branchId, organizationId } }),
        tx.branchLicense.findMany({
          where: { organizationId, branchId, isActive: true, validUntil: { gte: today } },
        }),
        tx.tenantMedicine.findMany({
          where: { organizationId, isActive: true },
          orderBy: { brandName: 'asc' },
        }),
        tx.inventoryBatch.findMany({
          where: { organizationId, branchId, isQuarantined: false, currentQtyUnits: { gt: 0 } },
          orderBy: { expiryDate: 'asc' },
        }),
      ]);

      const batchesByMed = new Map<string, typeof batches>();
      for (const b of batches) {
        const list = batchesByMed.get(b.tenantMedicineId) ?? [];
        list.push(b);
        batchesByMed.set(b.tenantMedicineId, list);
      }

      return {
        branchId: branch.id,
        branchCode: branch.code,
        branchName: branch.name,
        stateCode: branch.stateCode,
        gstin: branch.gstin,
        activeLicenses: licenses.map((l) => l.formType as LicenseFormType),
        snapshotGeneratedAt: new Date().toISOString(),
        medicines: medicines.map((m) => ({
          id: m.id,
          localSku: m.localSku,
          barcode: m.barcode,
          brandName: m.brandName,
          genericComposition: m.genericComposition,
          manufacturerName: m.manufacturerName,
          dosageForm: m.dosageForm,
          packLabel: m.packLabel,
          unitsPerPack: m.unitsPerPack,
          hsnCode: m.hsnCode,
          gstRate: Number(m.gstRate),
          scheduleClass: m.scheduleClass as MedicineScheduleClass,
          rackLocation: m.rackLocation,
          batches: (batchesByMed.get(m.id) ?? []).map((b) => ({
            id: b.id,
            tenantMedicineId: b.tenantMedicineId,
            batchNumber: b.batchNumber,
            expiryDate: b.expiryDate.toISOString().slice(0, 10),
            mrp: Number(b.mrp),
            purchaseRate: Number(b.purchaseRate),
            currentQtyUnits: b.currentQtyUnits,
            isQuarantined: b.isQuarantined,
          })),
        })),
      };
    });
  }

  async createInvoice(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreatePosInvoiceInput,
    idempotencyKey: string | undefined,
    meta: RequestMeta,
    options: { allowOfflineOversell?: boolean } = {},
  ) {
    const effectiveKey = idempotencyKey || input.clientTxnUuid;

    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const existingKey = await tx.idempotencyKey.findUnique({
        where: {
          organizationId_scope_key: {
            organizationId: profile.organizationId,
            scope: 'POS_INVOICE',
            key: effectiveKey,
          },
        },
      });
      if (existingKey) {
        return existingKey.responseJson;
      }

      const [branch, activeLicenses] = await Promise.all([
        tx.branch.findFirstOrThrow({ where: { id: branchId, organizationId: profile.organizationId } }),
        tx.branchLicense.findMany({
          where: { organizationId: profile.organizationId, branchId, isActive: true, validUntil: { gte: new Date() } },
        }),
      ]);
      const licenseSet = new Set(activeLicenses.map((l) => l.formType));

      const medicineIds = Array.from(new Set(input.items.map((i) => i.tenantMedicineId)));
      const medicines = await tx.tenantMedicine.findMany({
        where: { organizationId: profile.organizationId, id: { in: medicineIds } },
      });
      const medMap = new Map(medicines.map((m) => [m.id, m]));
      if (medMap.size !== medicineIds.length) {
        throw new NotFoundException({ code: 'MEDICINE_NOT_FOUND', message: 'One or more medicines not found' });
      }

      // Lock all batches for requested medicines in active branch (ordered by id to avoid deadlocks)
      const lockedBatches = await tx.$queryRaw<LockedBatchRow[]>`
        SELECT id, tenant_medicine_id, batch_number, expiry_date, mrp::text, purchase_rate::text, current_qty_units, is_quarantined
        FROM tenant.inventory_batches
        WHERE organization_id = ${profile.organizationId}::uuid
          AND branch_id = ${branchId}::uuid
          AND tenant_medicine_id = ANY(${medicineIds}::uuid[])
        ORDER BY id ASC
        FOR UPDATE
      `;

      const batchById = new Map(lockedBatches.map((b) => [b.id, b]));
      const batchesByMed = new Map<string, LockedBatchRow[]>();
      for (const b of lockedBatches) {
        const arr = batchesByMed.get(b.tenant_medicine_id) ?? [];
        arr.push(b);
        batchesByMed.set(b.tenant_medicine_id, arr);
      }

      const billDate = input.billedAt ? new Date(input.billedAt) : new Date();
      const billDayStart = new Date(billDate.getFullYear(), billDate.getMonth(), billDate.getDate());
      const isInterState =
        Boolean(input.placeOfSupplyStateCode) && input.placeOfSupplyStateCode !== branch.stateCode;

      const resolvedLines: Array<{
        medicine: (typeof medicines)[number];
        batch: LockedBatchRow;
        quantityUnits: number;
        unitSellingPrice: number;
        discountPct: number;
        calc: ReturnType<typeof calculateGstInclusiveLine>;
        unitCost: number;
        openingBalanceBefore: number;
        closingBalanceAfter: number;
        oversellShortfall: boolean;
      }> = [];

      let needsReconcile = false;

      for (const reqItem of input.items) {
        const med = medMap.get(reqItem.tenantMedicineId)!;

        // Regulatory License & Prescription Gateways
        if (med.scheduleClass === 'X') {
          if (!licenseSet.has('FORM_20F')) {
            throw new ForbiddenException({
              code: 'SCHEDULE_X_LICENSE_REQUIRED',
              message: `Branch ${branch.code} lacks an active Form 20F licence required for Schedule X medicine ${med.brandName}`,
            });
          }
          if (!input.patientName?.trim() || !input.prescriberName?.trim()) {
            throw new BadRequestException({
              code: 'SCHEDULE_X_RX_DETAILS_REQUIRED',
              message: `Patient name and prescriber name are mandatory for Schedule X medicine ${med.brandName}`,
            });
          }
        } else if (med.scheduleClass === 'H1') {
          if (!input.patientName?.trim() || !input.prescriberName?.trim()) {
            throw new BadRequestException({
              code: 'SCHEDULE_H1_DETAILS_REQUIRED',
              message: `Patient name and prescriber name are mandatory for Schedule H1 medicine ${med.brandName}`,
            });
          }
        } else if (med.scheduleClass === 'NDPS') {
          if (!licenseSet.has('NDPS')) {
            throw new ForbiddenException({
              code: 'NDPS_LICENSE_REQUIRED',
              message: `Branch ${branch.code} lacks an active NDPS licence for ${med.brandName}`,
            });
          }
          if (!input.patientName?.trim() || !input.prescriberName?.trim()) {
            throw new BadRequestException({
              code: 'NDPS_DETAILS_REQUIRED',
              message: `Patient and prescriber details are mandatory for NDPS medicine ${med.brandName}`,
            });
          }
        } else if (med.scheduleClass === 'C_C1' && !licenseSet.has('FORM_21')) {
          throw new ForbiddenException({
            code: 'FORM_21_LICENSE_REQUIRED',
            message: `Branch ${branch.code} lacks an active Form 21 licence for Schedule C/C(1) medicine ${med.brandName}`,
          });
        }

        const allocations: Array<{ batch: LockedBatchRow; units: number; shortfall: boolean }> = [];

        if (reqItem.batchId) {
          const explicitBatch = batchById.get(reqItem.batchId);
          if (!explicitBatch || explicitBatch.tenant_medicine_id !== med.id) {
            throw new NotFoundException({ code: 'BATCH_NOT_FOUND', message: 'Specified batch not found in branch' });
          }
          if (explicitBatch.is_quarantined) {
            throw new BadRequestException({
              code: 'BATCH_QUARANTINED',
              message: `Batch ${explicitBatch.batch_number} is quarantined`,
            });
          }
          if (new Date(explicitBatch.expiry_date) < billDayStart) {
            throw new BadRequestException({
              code: 'BATCH_EXPIRED',
              message: `Batch ${explicitBatch.batch_number} expired on ${explicitBatch.expiry_date.toISOString().slice(0, 10)}`,
            });
          }
          if (explicitBatch.current_qty_units < reqItem.quantityUnits) {
            if (!options.allowOfflineOversell) {
              throw new ConflictException({
                code: 'INSUFFICIENT_BATCH_STOCK',
                message: `Batch ${explicitBatch.batch_number} has only ${explicitBatch.current_qty_units} units available`,
              });
            }
            needsReconcile = true;
            allocations.push({ batch: explicitBatch, units: reqItem.quantityUnits, shortfall: true });
          } else {
            allocations.push({ batch: explicitBatch, units: reqItem.quantityUnits, shortfall: false });
          }
        } else {
          const medBatches = batchesByMed.get(med.id) ?? [];
          const fefo = allocateFefoBatches(
            medBatches.map((b) => ({
              id: b.id,
              batchNumber: b.batch_number,
              expiryDate: b.expiry_date,
              currentQtyUnits: b.current_qty_units,
              isQuarantined: b.is_quarantined,
            })),
            reqItem.quantityUnits,
            billDayStart,
          );

          if (fefo.remainingShortfall > 0) {
            if (!options.allowOfflineOversell || medBatches.length === 0) {
              throw new ConflictException({
                code: 'INSUFFICIENT_STOCK',
                message: `Insufficient non-expired stock for ${med.brandName} (shortfall: ${fefo.remainingShortfall})`,
              });
            }
            needsReconcile = true;
            for (const a of fefo.allocations) {
              allocations.push({ batch: batchById.get(a.batchId)!, units: a.allocatedUnits, shortfall: false });
            }
            // Assign remaining shortfall to earliest non-quarantined batch for reconciliation
            const fallbackBatch = medBatches.find((b) => !b.is_quarantined)!;
            if (!fallbackBatch) {
              throw new ConflictException({ code: 'INSUFFICIENT_STOCK', message: `No batch found for ${med.brandName}` });
            }
            allocations.push({ batch: fallbackBatch, units: fefo.remainingShortfall, shortfall: true });
          } else {
            for (const a of fefo.allocations) {
              allocations.push({ batch: batchById.get(a.batchId)!, units: a.allocatedUnits, shortfall: false });
            }
          }
        }

        for (const alloc of allocations) {
          const mrp = Number(alloc.batch.mrp);
          const sellingPrice = reqItem.unitSellingPrice ?? mrp;
          if (sellingPrice > mrp + 0.001) {
            throw new BadRequestException({
              code: 'MRP_CAP_EXCEEDED',
              message: `Selling price ₹${sellingPrice} exceeds statutory MRP ₹${mrp} for ${med.brandName} (${alloc.batch.batch_number})`,
            });
          }

          const calc = calculateGstInclusiveLine({
            quantity: alloc.units,
            unitPriceInclusiveOfGst: sellingPrice,
            discountPct: reqItem.discountPct,
            gstRate: Number(med.gstRate),
            isInterState,
          });

          const prevQty = alloc.batch.current_qty_units;
          const nextQty = prevQty - alloc.units;
          alloc.batch.current_qty_units = nextQty;

          resolvedLines.push({
            medicine: med,
            batch: alloc.batch,
            quantityUnits: alloc.units,
            unitSellingPrice: sellingPrice,
            discountPct: reqItem.discountPct,
            calc,
            unitCost: Number(alloc.batch.purchase_rate),
            openingBalanceBefore: prevQty,
            closingBalanceAfter: nextQty,
            oversellShortfall: alloc.shortfall,
          });
        }
      }

      const subtotalTaxable = roundMoney(resolvedLines.reduce((s, l) => s + l.calc.taxableValue, 0));
      const discountTotal = roundMoney(resolvedLines.reduce((s, l) => s + l.calc.discountAmount, 0));
      const cgstTotal = roundMoney(resolvedLines.reduce((s, l) => s + l.calc.cgstAmount, 0));
      const sgstTotal = roundMoney(resolvedLines.reduce((s, l) => s + l.calc.sgstAmount, 0));
      const igstTotal = roundMoney(resolvedLines.reduce((s, l) => s + l.calc.igstAmount, 0));
      const rawNet = roundMoney(resolvedLines.reduce((s, l) => s + l.calc.netPayable, 0));
      const grandTotal = Math.round(rawNet);
      const roundOff = roundMoney(grandTotal - rawNet);
      const cogsTotal = roundMoney(resolvedLines.reduce((s, l) => s + l.unitCost * l.quantityUnits, 0));

      const paymentTotal = roundMoney(input.payments.reduce((s, p) => s + p.amount, 0));
      if (paymentTotal + 0.01 < grandTotal) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_PAYMENT',
          message: `Total payments (₹${paymentTotal}) less than invoice grand total (₹${grandTotal})`,
        });
      }

      const invoiceId = generateUuidV7();
      const invoiceNumber =
        input.invoiceNumber ??
        `${branch.code}-${input.terminalCode ?? 'POS'}-${Date.now().toString(36).toUpperCase()}`.slice(0, 32);

      const syncStatus = options.allowOfflineOversell
        ? needsReconcile
          ? 'RECONCILE_REQUIRED'
          : 'OFFLINE_SYNCED'
        : 'ONLINE';

      const invoice = await tx.salesInvoice.create({
        data: {
          id: invoiceId,
          organizationId: profile.organizationId,
          branchId,
          customerId: input.customerId ?? null,
          cashierUserId: profile.userId,
          invoiceNumber,
          clientTxnUuid: input.clientTxnUuid,
          terminalCode: input.terminalCode ?? null,
          buyerGstin: input.buyerGstin ?? null,
          placeOfSupplyStateCode: input.placeOfSupplyStateCode ?? branch.stateCode,
          patientName: input.patientName ?? null,
          patientAddress: input.patientAddress ?? null,
          prescriberName: input.prescriberName ?? null,
          prescriberAddress: input.prescriberAddress ?? null,
          prescriptionRefNo: input.prescriptionRefNo ?? null,
          subtotalTaxable,
          discountTotal,
          cgstTotal,
          sgstTotal,
          igstTotal,
          roundOff,
          grandTotal,
          cogsTotal,
          syncStatus,
          billedAt: billDate,
        },
      });

      for (const line of resolvedLines) {
        await tx.inventoryBatch.update({
          where: { id: line.batch.id },
          data: { currentQtyUnits: line.closingBalanceAfter },
        });

        await tx.salesInvoiceItem.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            salesInvoiceId: invoiceId,
            tenantMedicineId: line.medicine.id,
            batchId: line.batch.id,
            medicineName: line.medicine.brandName,
            batchNumber: line.batch.batch_number,
            expiryDate: line.batch.expiry_date,
            hsnCode: line.medicine.hsnCode,
            quantityUnits: line.quantityUnits,
            mrpPerUnit: Number(line.batch.mrp),
            unitSellingPrice: line.unitSellingPrice,
            discountPct: line.discountPct,
            discountAmount: line.calc.discountAmount,
            gstRate: Number(line.medicine.gstRate),
            taxableValue: line.calc.taxableValue,
            cgstAmount: line.calc.cgstAmount,
            sgstAmount: line.calc.sgstAmount,
            igstAmount: line.calc.igstAmount,
            lineTotal: line.calc.netPayable,
            unitCost: line.unitCost,
          },
        });

        await tx.stockMovement.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            batchId: line.batch.id,
            movementType: 'SALE_POS',
            qtyDeltaUnits: -line.quantityUnits,
            balanceAfterUnits: line.closingBalanceAfter,
            unitCost: line.unitCost,
            referenceType: 'SALES_INVOICE',
            referenceId: invoiceId,
            reasonCode: line.oversellShortfall ? 'OFFLINE_OVERSELL_RECONCILE' : null,
            actorUserId: profile.userId,
            clientIdempotencyKey: effectiveKey,
          },
        });

        // Append Statutory Register Entry for Schedule H1 / X / NDPS
        if (
          line.medicine.scheduleClass === 'H1' ||
          line.medicine.scheduleClass === 'X' ||
          line.medicine.scheduleClass === 'NDPS'
        ) {
          const registerType =
            line.medicine.scheduleClass === 'H1'
              ? 'SCHEDULE_H1'
              : line.medicine.scheduleClass === 'X'
                ? 'SCHEDULE_X'
                : 'NDPS';
          const lastSerial = await tx.statutoryRegisterEntry.aggregate({
            where: { branchId, registerType },
            _max: { serialNo: true },
          });
          const nextSerial = (lastSerial._max.serialNo ?? 0) + 1;
          const retentionYears = registerType === 'SCHEDULE_H1' ? 3 : 5;
          const retentionUntil = new Date(billDate);
          retentionUntil.setFullYear(retentionUntil.getFullYear() + retentionYears);

          await tx.statutoryRegisterEntry.create({
            data: {
              id: generateUuidV7(),
              organizationId: profile.organizationId,
              branchId,
              registerType,
              serialNo: nextSerial,
              entryDate: billDate,
              salesInvoiceId: invoiceId,
              invoiceNumber,
              patientName: input.patientName ?? 'Walk-in',
              patientAddress: input.patientAddress ?? 'N/A',
              prescriberName: input.prescriberName ?? 'RMP',
              prescriberAddress: input.prescriberAddress ?? 'N/A',
              drugName: `${line.medicine.brandName} (${line.medicine.genericComposition})`,
              batchNumber: line.batch.batch_number,
              qtySupplied: line.quantityUnits,
              openingBalance: line.openingBalanceBefore,
              closingBalance: line.closingBalanceAfter,
              dispensedByUserId: profile.userId,
              retentionUntil,
            },
          });
        }
      }

      await tx.salesPayment.createMany({
        data: input.payments.map((p) => ({
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          salesInvoiceId: invoiceId,
          method: p.method,
          amount: p.amount,
          referenceNo: p.referenceNo ?? null,
          paidAt: billDate,
        })),
      });

      // Balanced Double-Entry Accounting:
      // Debit Cash/UPI/Card/Receivable; Credit Sales Revenue + Output GST
      // Plus COGS Debit / Inventory Asset Credit
      const journalLines = [];
      let remainingInvoiceCredit = grandTotal;
      for (const p of input.payments) {
        const applied = Math.min(p.amount, remainingInvoiceCredit);
        remainingInvoiceCredit = roundMoney(remainingInvoiceCredit - applied);
        if (applied <= 0) continue;
        const accountCode =
          p.method === 'CASH'
            ? '1000'
            : p.method === 'CREDIT_ACCOUNT'
              ? '1100'
              : '1010';
        journalLines.push({ accountCode, debit: applied, credit: 0 });
      }
      const netRevenueCredit = roundMoney(grandTotal - cgstTotal - sgstTotal - igstTotal);
      journalLines.push({ accountCode: '4000', debit: 0, credit: netRevenueCredit });
      if (cgstTotal > 0) journalLines.push({ accountCode: '2100', debit: 0, credit: cgstTotal });
      if (sgstTotal > 0) journalLines.push({ accountCode: '2110', debit: 0, credit: sgstTotal });
      if (igstTotal > 0) journalLines.push({ accountCode: '2120', debit: 0, credit: igstTotal });
      if (cogsTotal > 0) {
        journalLines.push({ accountCode: '5000', debit: cogsTotal, credit: 0 });
        journalLines.push({ accountCode: '1200', debit: 0, credit: cogsTotal });
      }

      await this.accounting.postJournalEntry(tx, {
        organizationId: profile.organizationId,
        branchId,
        referenceType: 'SALES_INVOICE',
        referenceId: invoiceId,
        description: `POS Sale ${invoiceNumber}`,
        actorUserId: profile.userId,
        lines: journalLines,
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: needsReconcile ? 'POS_OFFLINE_OVERSELL_RECONCILE_REQUIRED' : 'POS_INVOICE_CREATED',
          resourceType: 'sales_invoice',
          resourceId: invoiceId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { invoiceNumber, grandTotal, syncStatus, itemCount: resolvedLines.length },
        },
        tx,
      );

      const fullInvoice = await tx.salesInvoice.findUniqueOrThrow({
        where: { id: invoiceId },
        include: { items: true, payments: true, branch: true },
      });

      const response = this.serializeInvoice(fullInvoice);

      await tx.idempotencyKey.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          scope: 'POS_INVOICE',
          key: effectiveKey,
          responseJson: response,
        },
      });

      return response;
    });
  }

  async syncOfflineBatch(
    profile: TenantSessionProfile,
    branchId: string,
    input: PosSyncBatchInput,
    meta: RequestMeta,
  ) {
    const results: Array<{ clientTxnUuid: string; status: string; invoiceNumber?: string; syncStatus?: string }> = [];

    for (const txn of input.transactions) {
      const inv = (await this.createInvoice(
        profile,
        branchId,
        { ...txn, terminalCode: txn.terminalCode ?? input.terminalCode },
        txn.clientTxnUuid,
        meta,
        { allowOfflineOversell: true },
      )) as { clientTxnUuid: string; invoiceNumber: string; syncStatus: string };

      results.push({
        clientTxnUuid: inv.clientTxnUuid,
        status: 'SYNCED',
        invoiceNumber: inv.invoiceNumber,
        syncStatus: inv.syncStatus,
      });
    }

    return { terminalCode: input.terminalCode, syncedCount: results.length, results };
  }

  async listInvoices(organizationId: string, branchId: string, limit = 50) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const rows = await tx.salesInvoice.findMany({
        where: { organizationId, branchId },
        include: { items: true, payments: true, branch: true },
        orderBy: { billedAt: 'desc' },
        take: limit,
      });
      return rows.map((r) => this.serializeInvoice(r));
    });
  }

  async getInvoice(organizationId: string, invoiceId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const inv = await tx.salesInvoice.findFirst({
        where: { id: invoiceId, organizationId },
        include: { items: true, payments: true, branch: true },
      });
      if (!inv) {
        throw new NotFoundException({ code: 'INVOICE_NOT_FOUND', message: 'Sales invoice not found' });
      }
      return this.serializeInvoice(inv);
    });
  }

  async createSalesReturn(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreateSalesReturnInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const invoice = await tx.salesInvoice.findFirst({
        where: { id: input.salesInvoiceId, organizationId: profile.organizationId, branchId },
        include: { items: true },
      });
      if (!invoice) {
        throw new NotFoundException({ code: 'INVOICE_NOT_FOUND', message: 'Invoice not found in active branch' });
      }

      const itemMap = new Map(invoice.items.map((i) => [i.id, i]));
      let refundTotal = 0;
      let restockCostTotal = 0;

      for (const reqItem of input.items) {
        const line = itemMap.get(reqItem.salesInvoiceItemId);
        if (!line) {
          throw new NotFoundException({ code: 'INVOICE_ITEM_NOT_FOUND', message: 'Invoice line item not found' });
        }
        if (reqItem.returnQtyUnits > line.quantityUnits) {
          throw new BadRequestException({
            code: 'RETURN_QTY_EXCEEDS_SOLD',
            message: `Cannot return ${reqItem.returnQtyUnits} units (sold ${line.quantityUnits})`,
          });
        }
        const disposition = reqItem.disposition ?? 'RESTOCKABLE';
        const isRestockable = disposition === 'RESTOCKABLE';
        const unitNet = Number(line.lineTotal) / line.quantityUnits;
        refundTotal = roundMoney(refundTotal + unitNet * reqItem.returnQtyUnits);
        if (isRestockable) {
          restockCostTotal = roundMoney(restockCostTotal + Number(line.unitCost) * reqItem.returnQtyUnits);
        }

        const locked = await tx.$queryRaw<Array<{ id: string; current_qty_units: number }>>`
          SELECT id, current_qty_units FROM tenant.inventory_batches
          WHERE id = ${line.batchId}::uuid FOR UPDATE
        `;
        const batch = locked[0];
        if (!batch) {
          throw new NotFoundException({ code: 'BATCH_NOT_FOUND', message: 'Original batch not found' });
        }
        const nextQty = isRestockable ? batch.current_qty_units + reqItem.returnQtyUnits : batch.current_qty_units;
        await tx.inventoryBatch.update({
          where: { id: batch.id },
          data: {
            currentQtyUnits: nextQty,
            ...(disposition === 'QUARANTINED' ? { isQuarantined: true } : {}),
          },
        });

        await tx.stockMovement.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            batchId: batch.id,
            movementType: 'SALE_RETURN',
            qtyDeltaUnits: isRestockable ? reqItem.returnQtyUnits : 0,
            balanceAfterUnits: nextQty,
            unitCost: Number(line.unitCost),
            referenceType: 'SALES_RETURN',
            referenceId: invoice.id,
            reasonCode: `[${disposition}] ${input.reason}`.slice(0, 120),
            actorUserId: profile.userId,
          },
        });
      }

      const returnId = generateUuidV7();
      const returnNumber = `RET-${Date.now().toString(36).toUpperCase()}`;
      const creditNoteNumber = `CN-${Date.now().toString(36).toUpperCase()}`;

      const salesReturn = await tx.salesReturn.create({
        data: {
          id: returnId,
          organizationId: profile.organizationId,
          branchId,
          salesInvoiceId: invoice.id,
          returnNumber,
          reason: input.reason,
          refundTotal,
          processedById: profile.userId,
        },
      });

      const creditNote = await tx.creditNote.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          salesReturnId: returnId,
          creditNoteNumber,
          amount: refundTotal,
        },
      });

      const journalLines = [
        { accountCode: '4100', debit: refundTotal, credit: 0 },
        { accountCode: '1000', debit: 0, credit: refundTotal },
      ];
      if (restockCostTotal > 0) {
        journalLines.push({ accountCode: '1200', debit: restockCostTotal, credit: 0 });
        journalLines.push({ accountCode: '5000', debit: 0, credit: restockCostTotal });
      }

      await this.accounting.postJournalEntry(tx, {
        organizationId: profile.organizationId,
        branchId,
        referenceType: 'SALES_RETURN',
        referenceId: returnId,
        description: `Sales Return ${returnNumber} / ${creditNoteNumber} against ${invoice.invoiceNumber}`,
        actorUserId: profile.userId,
        lines: journalLines,
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'POS_SALES_RETURN_CREATED',
          resourceType: 'sales_return',
          resourceId: returnId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { returnNumber, creditNoteNumber, refundTotal },
        },
        tx,
      );

      return { ...salesReturn, refundTotal: Number(salesReturn.refundTotal), creditNote };
    });
  }

  private serializeInvoice(inv: {
    id: string;
    organizationId: string;
    branchId: string;
    invoiceNumber: string;
    clientTxnUuid: string;
    terminalCode: string | null;
    buyerGstin: string | null;
    placeOfSupplyStateCode: string;
    patientName: string | null;
    prescriberName: string | null;
    subtotalTaxable: unknown;
    discountTotal: unknown;
    cgstTotal: unknown;
    sgstTotal: unknown;
    igstTotal: unknown;
    roundOff: unknown;
    grandTotal: unknown;
    cogsTotal: unknown;
    syncStatus: string;
    billedAt: Date;
    branch?: { code: string; name: string; gstin: string | null; addressLine1: string; city: string; stateCode: string; pincode: string };
    items: Array<{
      id: string;
      tenantMedicineId: string;
      batchId: string;
      medicineName: string;
      batchNumber: string;
      expiryDate: Date;
      hsnCode: string;
      quantityUnits: number;
      mrpPerUnit: unknown;
      unitSellingPrice: unknown;
      discountPct: unknown;
      discountAmount: unknown;
      gstRate: unknown;
      taxableValue: unknown;
      cgstAmount: unknown;
      sgstAmount: unknown;
      igstAmount: unknown;
      lineTotal: unknown;
    }>;
    payments: Array<{ id: string; method: string; amount: unknown; referenceNo: string | null }>;
  }) {
    return {
      id: inv.id,
      organizationId: inv.organizationId,
      branchId: inv.branchId,
      invoiceNumber: inv.invoiceNumber,
      clientTxnUuid: inv.clientTxnUuid,
      terminalCode: inv.terminalCode,
      buyerGstin: inv.buyerGstin,
      placeOfSupplyStateCode: inv.placeOfSupplyStateCode,
      patientName: inv.patientName,
      prescriberName: inv.prescriberName,
      subtotalTaxable: Number(inv.subtotalTaxable),
      discountTotal: Number(inv.discountTotal),
      cgstTotal: Number(inv.cgstTotal),
      sgstTotal: Number(inv.sgstTotal),
      igstTotal: Number(inv.igstTotal),
      roundOff: Number(inv.roundOff),
      grandTotal: Number(inv.grandTotal),
      cogsTotal: Number(inv.cogsTotal),
      syncStatus: inv.syncStatus,
      billedAt: inv.billedAt.toISOString(),
      branch: inv.branch ?? null,
      items: inv.items.map((i) => ({
        id: i.id,
        tenantMedicineId: i.tenantMedicineId,
        batchId: i.batchId,
        medicineName: i.medicineName,
        batchNumber: i.batchNumber,
        expiryDate: i.expiryDate.toISOString().slice(0, 10),
        hsnCode: i.hsnCode,
        quantityUnits: i.quantityUnits,
        mrpPerUnit: Number(i.mrpPerUnit),
        unitSellingPrice: Number(i.unitSellingPrice),
        discountPct: Number(i.discountPct),
        discountAmount: Number(i.discountAmount),
        gstRate: Number(i.gstRate),
        taxableValue: Number(i.taxableValue),
        cgstAmount: Number(i.cgstAmount),
        sgstAmount: Number(i.sgstAmount),
        igstAmount: Number(i.igstAmount),
        lineTotal: Number(i.lineTotal),
      })),
      payments: inv.payments.map((p) => ({
        id: p.id,
        method: p.method,
        amount: Number(p.amount),
        referenceNo: p.referenceNo,
      })),
    };
  }
}
