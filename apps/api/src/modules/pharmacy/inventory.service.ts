import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateUuidV7, roundMoney } from '@medrishi/shared';
import type { TenantSessionProfile } from '@medrishi/types';
import type {
  CreateBranchLicenseInput,
  CreatePosTerminalInput,
  CreateStockTransferInput,
  CreateTenantMedicineInput,
  StockAdjustmentInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';
import { AccountingService } from './accounting.service.js';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly accounting: AccountingService,
  ) {}

  async listBranchLicenses(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, (tx) =>
      tx.branchLicense.findMany({
        where: { organizationId, branchId },
        orderBy: { formType: 'asc' },
      }),
    );
  }

  async addBranchLicense(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreateBranchLicenseInput,
    meta: RequestMeta,
  ) {
    try {
      return await this.prisma.withTenant(profile.organizationId, async (tx) => {
        const created = await tx.branchLicense.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            formType: input.formType,
            licenseNumber: input.licenseNumber,
            validFrom: new Date(input.validFrom),
            validUntil: new Date(input.validUntil),
            isActive: true,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            branchId,
            action: 'BRANCH_LICENSE_ADDED',
            resourceType: 'branch_license',
            resourceId: created.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { formType: input.formType, validUntil: input.validUntil },
          },
          tx,
        );
        return created;
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'LICENSE_EXISTS', message: 'License already exists on branch' });
      }
      throw err;
    }
  }

  async listTerminals(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, (tx) =>
      tx.posTerminal.findMany({
        where: { organizationId, branchId },
        orderBy: { terminalCode: 'asc' },
      }),
    );
  }

  async createTerminal(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreatePosTerminalInput,
    meta: RequestMeta,
  ) {
    try {
      return await this.prisma.withTenant(profile.organizationId, async (tx) => {
        const terminal = await tx.posTerminal.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            terminalCode: input.terminalCode,
            name: input.name,
            isActive: true,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            branchId,
            action: 'POS_TERMINAL_REGISTERED',
            resourceType: 'pos_terminal',
            resourceId: terminal.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { terminalCode: terminal.terminalCode },
          },
          tx,
        );
        return terminal;
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'TERMINAL_EXISTS', message: 'Terminal code already exists on branch' });
      }
      throw err;
    }
  }

  async listMedicines(organizationId: string, branchId?: string | null, search?: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const meds = await tx.tenantMedicine.findMany({
        where: {
          organizationId,
          ...(search
            ? {
                OR: [
                  { brandName: { contains: search, mode: 'insensitive' } },
                  { genericComposition: { contains: search, mode: 'insensitive' } },
                  { localSku: { contains: search, mode: 'insensitive' } },
                  { barcode: { equals: search } },
                ],
              }
            : {}),
        },
        include: {
          batches: {
            where: branchId ? { branchId } : undefined,
            orderBy: { expiryDate: 'asc' },
          },
        },
        orderBy: { brandName: 'asc' },
        take: 200,
      });

      return meds.map((m) => {
        const activeQty = m.batches
          .filter((b) => !b.isQuarantined)
          .reduce((s, b) => s + b.currentQtyUnits, 0);
        return {
          ...m,
          gstRate: Number(m.gstRate),
          totalBranchQty: activeQty,
          batches: m.batches.map((b) => ({
            ...b,
            mrp: Number(b.mrp),
            purchaseRate: Number(b.purchaseRate),
            ptr: b.ptr ? Number(b.ptr) : null,
          })),
        };
      });
    });
  }

  async createMedicine(
    profile: TenantSessionProfile,
    input: CreateTenantMedicineInput,
    meta: RequestMeta,
  ) {
    try {
      return await this.prisma.withTenant(profile.organizationId, async (tx) => {
        const med = await tx.tenantMedicine.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            localSku: input.localSku,
            barcode: input.barcode ?? null,
            brandName: input.brandName,
            genericComposition: input.genericComposition,
            manufacturerName: input.manufacturerName ?? null,
            dosageForm: input.dosageForm,
            packLabel: input.packLabel,
            unitsPerPack: input.unitsPerPack,
            hsnCode: input.hsnCode,
            gstRate: input.gstRate,
            scheduleClass: input.scheduleClass,
            minStockLevel: input.minStockLevel,
            reorderQty: input.reorderQty,
            rackLocation: input.rackLocation ?? null,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            action: 'TENANT_MEDICINE_CREATED',
            resourceType: 'tenant_medicine',
            resourceId: med.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { localSku: med.localSku, scheduleClass: med.scheduleClass },
          },
          tx,
        );
        return { ...med, gstRate: Number(med.gstRate) };
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'SKU_EXISTS', message: 'Local SKU already exists' });
      }
      throw err;
    }
  }

  async listBatches(organizationId: string, branchId: string, filter?: 'expiring' | 'expired' | 'low') {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const now = new Date();
      const sixtyDays = new Date(now.getTime() + 60 * 86_400_000);
      const batches = await tx.inventoryBatch.findMany({
        where: {
          organizationId,
          branchId,
          ...(filter === 'expired' ? { expiryDate: { lt: now }, currentQtyUnits: { gt: 0 } } : {}),
          ...(filter === 'expiring'
            ? { expiryDate: { gte: now, lte: sixtyDays }, currentQtyUnits: { gt: 0 } }
            : {}),
        },
        include: {
          medicine: {
            select: { brandName: true, genericComposition: true, localSku: true, scheduleClass: true },
          },
        },
        orderBy: { expiryDate: 'asc' },
        take: 250,
      });

      return batches.map((b) => ({
        ...b,
        mrp: Number(b.mrp),
        purchaseRate: Number(b.purchaseRate),
        ptr: b.ptr ? Number(b.ptr) : null,
      }));
    });
  }

  async listMovements(organizationId: string, branchId: string, limit = 100) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const rows = await tx.stockMovement.findMany({
        where: { organizationId, branchId },
        include: {
          batch: {
            select: {
              batchNumber: true,
              medicine: { select: { brandName: true, localSku: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
      return rows.map((r) => ({ ...r, unitCost: Number(r.unitCost) }));
    });
  }

  async adjustStock(
    profile: TenantSessionProfile,
    branchId: string,
    input: StockAdjustmentInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      // Lock batch row to serialize concurrent adjustments/sales
      const locked = await tx.$queryRaw<
        Array<{ id: string; current_qty_units: number; purchase_rate: string; branch_id: string }>
      >`
        SELECT id, current_qty_units, purchase_rate::text, branch_id
        FROM tenant.inventory_batches
        WHERE id = ${input.batchId}::uuid AND branch_id = ${branchId}::uuid
        FOR UPDATE
      `;
      const row = locked[0];
      if (!row) {
        throw new NotFoundException({ code: 'BATCH_NOT_FOUND', message: 'Batch not found in active branch' });
      }

      const nextQty = row.current_qty_units + input.qtyDeltaUnits;
      if (nextQty < 0) {
        throw new BadRequestException({
          code: 'INSUFFICIENT_BATCH_STOCK',
          message: `Cannot adjust below zero (current: ${row.current_qty_units}, delta: ${input.qtyDeltaUnits})`,
        });
      }

      const unitCost = Number(row.purchase_rate);
      await tx.inventoryBatch.update({
        where: { id: row.id },
        data: {
          currentQtyUnits: nextQty,
          ...(input.adjustmentType === 'ADJUSTMENT_EXPIRED' ? { isQuarantined: true, quarantineReason: input.reasonCode } : {}),
        },
      });

      const movement = await tx.stockMovement.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          branchId,
          batchId: row.id,
          movementType: input.adjustmentType,
          qtyDeltaUnits: input.qtyDeltaUnits,
          balanceAfterUnits: nextQty,
          unitCost,
          referenceType: 'STOCK_ADJUSTMENT',
          referenceId: row.id,
          reasonCode: input.reasonCode,
          actorUserId: profile.userId,
        },
      });

      const costValue = roundMoney(Math.abs(input.qtyDeltaUnits) * unitCost);
      if (costValue > 0) {
        const isLoss = input.qtyDeltaUnits < 0;
        await this.accounting.postJournalEntry(tx, {
          organizationId: profile.organizationId,
          branchId,
          referenceType: 'STOCK_ADJUSTMENT',
          referenceId: movement.id,
          description: `Stock adjustment (${input.adjustmentType}): ${input.reasonCode}`,
          actorUserId: profile.userId,
          lines: isLoss
            ? [
                { accountCode: '5100', debit: costValue, credit: 0 },
                { accountCode: '1200', debit: 0, credit: costValue },
              ]
            : [
                { accountCode: '1200', debit: costValue, credit: 0 },
                { accountCode: '5100', debit: 0, credit: costValue },
              ],
        });
      }

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'INVENTORY_ADJUSTED',
          resourceType: 'inventory_batch',
          resourceId: row.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            adjustmentType: input.adjustmentType,
            qtyDeltaUnits: input.qtyDeltaUnits,
            balanceAfterUnits: nextQty,
            reasonCode: input.reasonCode,
          },
        },
        tx,
      );

      return { batchId: row.id, previousQty: row.current_qty_units, currentQtyUnits: nextQty, movementId: movement.id };
    });
  }

  async listTransfers(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, async (tx) =>
      tx.stockTransfer.findMany({
        where: {
          organizationId,
          OR: [{ fromBranchId: branchId }, { toBranchId: branchId }],
        },
        include: {
          fromBranch: { select: { code: true, name: true } },
          toBranch: { select: { code: true, name: true } },
          items: true,
        },
        orderBy: { dispatchedAt: 'desc' },
        take: 100,
      }),
    );
  }

  async createTransfer(
    profile: TenantSessionProfile,
    fromBranchId: string,
    input: CreateStockTransferInput,
    meta: RequestMeta,
  ) {
    if (fromBranchId === input.toBranchId) {
      throw new BadRequestException({ code: 'SAME_BRANCH_TRANSFER', message: 'Source and destination branches must differ' });
    }

    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const destBranch = await tx.branch.findFirst({
        where: { id: input.toBranchId, organizationId: profile.organizationId, isActive: true },
      });
      if (!destBranch) {
        throw new NotFoundException({ code: 'DESTINATION_BRANCH_NOT_FOUND', message: 'Destination branch not found' });
      }

      const transferId = generateUuidV7();
      const transferNumber = `TRF-${Date.now().toString(36).toUpperCase()}`;

      await tx.stockTransfer.create({
        data: {
          id: transferId,
          organizationId: profile.organizationId,
          transferNumber,
          fromBranchId,
          toBranchId: input.toBranchId,
          status: 'DISPATCHED',
          notes: input.notes ?? null,
          dispatchedById: profile.userId,
        },
      });

      for (const item of input.items) {
        const locked = await tx.$queryRaw<
          Array<{
            id: string;
            tenant_medicine_id: string;
            batch_number: string;
            current_qty_units: number;
            purchase_rate: string;
          }>
        >`
          SELECT id, tenant_medicine_id, batch_number, current_qty_units, purchase_rate::text
          FROM tenant.inventory_batches
          WHERE id = ${item.batchId}::uuid AND branch_id = ${fromBranchId}::uuid AND is_quarantined = false
          FOR UPDATE
        `;
        const batch = locked[0];
        if (!batch) {
          throw new NotFoundException({ code: 'BATCH_NOT_FOUND', message: `Batch ${item.batchId} unavailable in source branch` });
        }
        if (batch.current_qty_units < item.qtyUnits) {
          throw new BadRequestException({
            code: 'INSUFFICIENT_STOCK',
            message: `Batch ${batch.batch_number} has ${batch.current_qty_units} units, requested ${item.qtyUnits}`,
          });
        }

        const nextQty = batch.current_qty_units - item.qtyUnits;
        await tx.inventoryBatch.update({ where: { id: batch.id }, data: { currentQtyUnits: nextQty } });

        await tx.stockTransferItem.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            stockTransferId: transferId,
            sourceBatchId: batch.id,
            tenantMedicineId: batch.tenant_medicine_id,
            batchNumber: batch.batch_number,
            qtyUnits: item.qtyUnits,
          },
        });

        await tx.stockMovement.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId: fromBranchId,
            batchId: batch.id,
            movementType: 'TRANSFER_OUT',
            qtyDeltaUnits: -item.qtyUnits,
            balanceAfterUnits: nextQty,
            unitCost: Number(batch.purchase_rate),
            referenceType: 'STOCK_TRANSFER',
            referenceId: transferId,
            actorUserId: profile.userId,
          },
        });
      }

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId: fromBranchId,
          action: 'STOCK_TRANSFER_DISPATCHED',
          resourceType: 'stock_transfer',
          resourceId: transferId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { transferNumber, toBranchId: input.toBranchId },
        },
        tx,
      );

      return tx.stockTransfer.findUniqueOrThrow({ where: { id: transferId }, include: { items: true } });
    });
  }

  async receiveTransfer(
    profile: TenantSessionProfile,
    branchId: string,
    transferId: string,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id: transferId, organizationId: profile.organizationId, toBranchId: branchId },
        include: { items: { include: { sourceBatch: true } } },
      });
      if (!transfer) {
        throw new NotFoundException({ code: 'TRANSFER_NOT_FOUND', message: 'Transfer not found for destination branch' });
      }
      if (transfer.status === 'RECEIVED') {
        throw new ConflictException({ code: 'TRANSFER_ALREADY_RECEIVED', message: 'Transfer already received' });
      }

      for (const item of transfer.items) {
        const existingDest = await tx.inventoryBatch.findUnique({
          where: {
            branchId_tenantMedicineId_batchNumber: {
              branchId,
              tenantMedicineId: item.tenantMedicineId,
              batchNumber: item.batchNumber,
            },
          },
        });

        let destBatchId: string;
        let nextQty: number;
        if (existingDest) {
          destBatchId = existingDest.id;
          nextQty = existingDest.currentQtyUnits + item.qtyUnits;
          await tx.inventoryBatch.update({ where: { id: destBatchId }, data: { currentQtyUnits: nextQty } });
        } else {
          destBatchId = generateUuidV7();
          nextQty = item.qtyUnits;
          await tx.inventoryBatch.create({
            data: {
              id: destBatchId,
              organizationId: profile.organizationId,
              branchId,
              tenantMedicineId: item.tenantMedicineId,
              batchNumber: item.batchNumber,
              mfgDate: item.sourceBatch.mfgDate,
              expiryDate: item.sourceBatch.expiryDate,
              mrp: item.sourceBatch.mrp,
              purchaseRate: item.sourceBatch.purchaseRate,
              ptr: item.sourceBatch.ptr,
              currentQtyUnits: nextQty,
            },
          });
        }

        await tx.stockMovement.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            branchId,
            batchId: destBatchId,
            movementType: 'TRANSFER_IN',
            qtyDeltaUnits: item.qtyUnits,
            balanceAfterUnits: nextQty,
            unitCost: Number(item.sourceBatch.purchaseRate),
            referenceType: 'STOCK_TRANSFER',
            referenceId: transfer.id,
            actorUserId: profile.userId,
          },
        });
      }

      const updated = await tx.stockTransfer.update({
        where: { id: transfer.id },
        data: { status: 'RECEIVED', receivedById: profile.userId, receivedAt: new Date() },
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'STOCK_TRANSFER_RECEIVED',
          resourceType: 'stock_transfer',
          resourceId: transfer.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );

      return updated;
    });
  }
}
