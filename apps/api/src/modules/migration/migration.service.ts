import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { generateUuidV7 } from '@medrishi/shared';
import type {
  MigrationDomainStatus,
  MigrationEntityType,
  MigrationReconciliationReport,
  MigrationRecoveryClass,
  MigrationSessionStatus,
  LegacyErpType,
  MigrationExtractionMethod,
} from '@medrishi/types';
import {
  migrationBatchRowSchema,
  migrationCustomerRowSchema,
  migrationMedicineRowSchema,
  migrationSupplierRowSchema,
  type CreateMigrationPairingInput,
  type FinalizeMigrationPreviewInput,
  type PairMigrationAgentInput,
  type UploadMigrationChunkInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';

@Injectable()
export class MigrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  private sha256(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  async createPairingSession(
    ctx: { organizationId: string; branchId: string; userId: string },
    dto: CreateMigrationPairingInput,
  ) {
    const rawCode = `MR-${randomBytes(2).toString('hex').toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
    const pairingCodeHash = this.sha256(rawCode);
    const expiresAt = new Date(Date.now() + 30 * 60_000);
    const sessionId = generateUuidV7();

    await this.prisma.withTenant(ctx.organizationId, async (tx) => {
      await tx.migrationSession.create({
        data: {
          id: sessionId,
          organizationId: ctx.organizationId,
          branchId: ctx.branchId,
          createdByUserId: ctx.userId,
          sourceSoftware: dto.sourceSoftware,
          extractionMethod: dto.extractionMethod,
          pairingCodeHash,
          pairingExpiresAt: expiresAt,
          status: 'PAIRED',
        },
      });
    });

    await this.audit.record({
      actorDomain: 'TENANT',
      actorUserId: ctx.userId,
      organizationId: ctx.organizationId,
      branchId: ctx.branchId,
      action: 'MIGRATION_PAIRING_CREATED',
      resourceType: 'migration_session',
      resourceId: sessionId,
      correlationId: sessionId,
      metadata: { sourceSoftware: dto.sourceSoftware, extractionMethod: dto.extractionMethod },
    });

    return {
      sessionId,
      pairingCode: rawCode,
      expiresAt: expiresAt.toISOString(),
      sourceSoftware: dto.sourceSoftware,
      extractionMethod: dto.extractionMethod,
    };
  }

  async pairAgent(dto: PairMigrationAgentInput) {
    const pairingHash = this.sha256(dto.pairingCode.trim().toUpperCase());
    const rows = await this.prisma.client.$queryRaw<
      Array<{
        id: string;
        organization_id: string;
        branch_id: string;
        pairing_expires_at: Date;
        agent_token_hash: string | null;
        status: string;
      }>
    >`SELECT * FROM tenant.migration_lookup_by_pairing_hash(${pairingHash})`;

    const found = rows[0];
    if (!found) {
      throw new UnauthorizedException({
        code: 'INVALID_PAIRING_CODE',
        message: 'Pairing code not found.',
      });
    }
    if (found.pairing_expires_at.getTime() < Date.now()) {
      throw new UnauthorizedException({
        code: 'PAIRING_CODE_EXPIRED',
        message: 'Pairing code has expired. Generate a new code in Pharmacy Admin.',
      });
    }
    if (found.agent_token_hash) {
      throw new ConflictException({
        code: 'PAIRING_CODE_ALREADY_USED',
        message: 'This pairing code has already been redeemed.',
      });
    }

    const agentSessionToken = `mr_mig_${randomBytes(24).toString('hex')}`;
    const agentTokenHash = this.sha256(agentSessionToken);

    const claimed = await this.prisma.withTenant(found.organization_id, async (tx) => {
      return tx.migrationSession.updateMany({
        where: { id: found.id, agentTokenHash: null },
        data: {
          agentTokenHash,
          agentHostname: dto.agentHostname,
          ...(dto.sourceSoftware ? { sourceSoftware: dto.sourceSoftware } : {}),
          ...(dto.extractionMethod ? { extractionMethod: dto.extractionMethod } : {}),
          status: 'PAIRED',
        },
      });
    });

    if (claimed.count === 0) {
      throw new ConflictException({
        code: 'PAIRING_CODE_ALREADY_USED',
        message: 'This pairing code has already been redeemed.',
      });
    }

    return {
      sessionId: found.id,
      organizationId: found.organization_id,
      branchId: found.branch_id,
      agentSessionToken,
    };
  }

  private async authenticateAgent(agentToken: string, sessionId: string) {
    if (!agentToken) {
      throw new UnauthorizedException({
        code: 'AGENT_TOKEN_MISSING',
        message: 'Migration agent bearer token required.',
      });
    }
    const hash = this.sha256(agentToken);
    const rows = await this.prisma.client.$queryRaw<
      Array<{ id: string; organization_id: string; branch_id: string; status: string }>
    >`SELECT * FROM tenant.migration_lookup_by_agent_hash(${hash})`;

    const session = rows[0];
    if (!session || session.id !== sessionId) {
      throw new UnauthorizedException({
        code: 'AGENT_TOKEN_INVALID',
        message: 'Invalid migration agent session token.',
      });
    }
    if (session.status === 'COMMITTED' || session.status === 'ROLLED_BACK') {
      throw new ConflictException({
        code: 'MIGRATION_SESSION_CLOSED',
        message: `Migration session is already ${session.status}.`,
      });
    }
    return session;
  }

  async uploadChunk(agentToken: string, sessionId: string, dto: UploadMigrationChunkInput) {
    const session = await this.authenticateAgent(agentToken, sessionId);
    return this.stageChunkInternal(session.organization_id, session.id, dto);
  }

  async stageChunkFromAdmin(
    organizationId: string,
    sessionId: string,
    dto: UploadMigrationChunkInput,
  ) {
    return this.stageChunkInternal(organizationId, sessionId, dto);
  }

  private async stageChunkInternal(
    organizationId: string,
    sessionId: string,
    dto: UploadMigrationChunkInput,
  ) {
    const computedHash = this.sha256(JSON.stringify(dto.rows));
    if (dto.sha256Hash && dto.sha256Hash !== computedHash) {
      throw new BadRequestException({
        code: 'CHUNK_CHECKSUM_MISMATCH',
        message: 'Chunk SHA-256 verification failed.',
      });
    }

    return this.prisma.withTenant(organizationId, async (tx) => {
      const existingSession = await tx.migrationSession.findUnique({ where: { id: sessionId } });
      if (!existingSession) {
        throw new NotFoundException({ code: 'MIGRATION_SESSION_NOT_FOUND', message: 'Session not found.' });
      }
      if (existingSession.status === 'COMMITTED' || existingSession.status === 'ROLLED_BACK') {
        throw new ConflictException({
          code: 'MIGRATION_SESSION_CLOSED',
          message: `Session is already ${existingSession.status}.`,
        });
      }

      const existing = await tx.migrationStagingChunk.findUnique({
        where: { sessionId_idempotencyKey: { sessionId, idempotencyKey: dto.idempotencyKey } },
      });
      if (existing) {
        return {
          deduplicated: true,
          chunkSeq: existing.chunkSeq,
          entityType: existing.entityType,
          rowCount: existing.rowCount,
        };
      }

      const chunk = await tx.migrationStagingChunk.create({
        data: {
          id: generateUuidV7(),
          organizationId,
          sessionId,
          chunkSeq: dto.chunkSeq,
          entityType: dto.entityType,
          idempotencyKey: dto.idempotencyKey,
          sha256Hash: computedHash,
          rowCount: dto.rows.length,
          payloadJson: dto.rows as unknown as object,
          status: 'STAGED',
        },
      });

      await tx.migrationSession.update({
        where: { id: sessionId },
        data: {
          status: 'STAGING',
          lastCheckpointChunkSeq: Math.max(existingSession.lastCheckpointChunkSeq, dto.chunkSeq),
        },
      });

      return {
        deduplicated: false,
        chunkSeq: chunk.chunkSeq,
        entityType: chunk.entityType,
        rowCount: chunk.rowCount,
      };
    });
  }

  async finalizePreview(agentToken: string, sessionId: string, dto: FinalizeMigrationPreviewInput) {
    const session = await this.authenticateAgent(agentToken, sessionId);
    return this.finalizePreviewInternal(session.organization_id, session.id, dto);
  }

  async finalizePreviewFromAdmin(
    organizationId: string,
    sessionId: string,
    dto: FinalizeMigrationPreviewInput,
  ) {
    return this.finalizePreviewInternal(organizationId, sessionId, dto);
  }

  private async finalizePreviewInternal(
    organizationId: string,
    sessionId: string,
    dto: FinalizeMigrationPreviewInput,
  ) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      await tx.migrationSession.update({
        where: { id: sessionId },
        data: {
          sourceCountsJson: dto.sourceCounts as unknown as object,
          domainClassificationJson: dto.domains as unknown as object,
          status: 'PREVIEW_READY',
        },
      });
    });
  }

  async listSessions(organizationId: string): Promise<MigrationReconciliationReport[]> {
    const sessions = await this.prisma.withTenant(organizationId, async (tx) => {
      return tx.migrationSession.findMany({
        where: { organizationId },
        include: { chunks: { select: { entityType: true, rowCount: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      });
    });

    return sessions.map((s) => this.buildReport(s));
  }

  async getReconciliation(organizationId: string, sessionId: string): Promise<MigrationReconciliationReport> {
    const session = await this.prisma.withTenant(organizationId, async (tx) => {
      return tx.migrationSession.findUnique({
        where: { id: sessionId },
        include: { chunks: { select: { entityType: true, rowCount: true } } },
      });
    });
    if (!session) {
      throw new NotFoundException({ code: 'MIGRATION_SESSION_NOT_FOUND', message: 'Session not found.' });
    }
    return this.buildReport(session);
  }

  private buildReport(s: {
    id: string;
    sourceSoftware: string;
    extractionMethod: string;
    status: string;
    agentHostname: string | null;
    lastCheckpointChunkSeq: number;
    sourceCountsJson: unknown;
    domainClassificationJson: unknown;
    importedCountsJson: unknown;
    committedAt: Date | null;
    rolledBackAt: Date | null;
    createdAt: Date;
    chunks: Array<{ entityType: string; rowCount: number }>;
  }): MigrationReconciliationReport {
    const staged = { medicines: 0, batches: 0, suppliers: 0, customers: 0 };
    for (const c of s.chunks) {
      const t = c.entityType as MigrationEntityType;
      if (t === 'MEDICINES') staged.medicines += c.rowCount;
      if (t === 'BATCHES') staged.batches += c.rowCount;
      if (t === 'SUPPLIERS') staged.suppliers += c.rowCount;
      if (t === 'CUSTOMERS') staged.customers += c.rowCount;
    }

    const src = (s.sourceCountsJson ?? {}) as Record<string, number>;
    const imp = (s.importedCountsJson ?? {}) as Record<string, number>;
    const rawDomains = Array.isArray(s.domainClassificationJson)
      ? (s.domainClassificationJson as Array<{
          domain: string;
          classification: MigrationRecoveryClass;
          notes?: string;
        }>)
      : [];

    const sourceMedicines = Number(src.medicines ?? staged.medicines);
    const sourceBatches = Number(src.batches ?? staged.batches);
    const sourceSuppliers = Number(src.suppliers ?? staged.suppliers);
    const sourceCustomers = Number(src.customers ?? staged.customers);

    const importedMedicines = Number(imp.medicines ?? 0);
    const importedBatches = Number(imp.batches ?? 0);
    const importedSuppliers = Number(imp.suppliers ?? 0);
    const importedCustomers = Number(imp.customers ?? 0);

    const domains: MigrationDomainStatus[] =
      rawDomains.length > 0
        ? rawDomains.map((d) => {
            const key = d.domain.toLowerCase();
            if (key.includes('medicine')) {
              return { ...d, sourceCount: sourceMedicines, stagedCount: staged.medicines, importedCount: importedMedicines };
            }
            if (key.includes('batch') || key.includes('stock')) {
              return { ...d, sourceCount: sourceBatches, stagedCount: staged.batches, importedCount: importedBatches };
            }
            if (key.includes('supplier')) {
              return { ...d, sourceCount: sourceSuppliers, stagedCount: staged.suppliers, importedCount: importedSuppliers };
            }
            if (key.includes('customer')) {
              return { ...d, sourceCount: sourceCustomers, stagedCount: staged.customers, importedCount: importedCustomers };
            }
            return { ...d, sourceCount: 0, stagedCount: 0, importedCount: 0 };
          })
        : [
            {
              domain: 'Medicine Master',
              classification: staged.medicines > 0 ? 'FULLY_RECOVERED' : 'UNAVAILABLE',
              sourceCount: sourceMedicines,
              stagedCount: staged.medicines,
              importedCount: importedMedicines,
            },
            {
              domain: 'Opening Batch Stock',
              classification: staged.batches > 0 ? 'FULLY_RECOVERED' : 'UNAVAILABLE',
              sourceCount: sourceBatches,
              stagedCount: staged.batches,
              importedCount: importedBatches,
            },
            {
              domain: 'Suppliers',
              classification: staged.suppliers > 0 ? 'FULLY_RECOVERED' : 'UNAVAILABLE',
              sourceCount: sourceSuppliers,
              stagedCount: staged.suppliers,
              importedCount: importedSuppliers,
            },
            {
              domain: 'Customers',
              classification: staged.customers > 0 ? 'PARTIALLY_RECOVERED' : 'UNAVAILABLE',
              sourceCount: sourceCustomers,
              stagedCount: staged.customers,
              importedCount: importedCustomers,
            },
          ];

    return {
      sessionId: s.id,
      sourceSoftware: s.sourceSoftware as LegacyErpType,
      extractionMethod: s.extractionMethod as MigrationExtractionMethod,
      status: s.status as MigrationSessionStatus,
      agentHostname: s.agentHostname,
      lastCheckpointChunkSeq: s.lastCheckpointChunkSeq,
      domains,
      totals: {
        sourceMedicines,
        stagedMedicines: staged.medicines,
        importedMedicines,
        sourceBatches,
        stagedBatches: staged.batches,
        importedBatches,
        sourceSuppliers,
        stagedSuppliers: staged.suppliers,
        importedSuppliers,
        sourceCustomers,
        stagedCustomers: staged.customers,
        importedCustomers,
      },
      committedAt: s.committedAt ? s.committedAt.toISOString() : null,
      rolledBackAt: s.rolledBackAt ? s.rolledBackAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
    };
  }

  async commitMigration(
    ctx: { organizationId: string; branchId: string; userId: string },
    sessionId: string,
  ): Promise<MigrationReconciliationReport> {
    await this.prisma.withTenant(ctx.organizationId, async (tx) => {
      const session = await tx.migrationSession.findUnique({
        where: { id: sessionId },
        include: { chunks: { orderBy: { chunkSeq: 'asc' } } },
      });
      if (!session) {
        throw new NotFoundException({ code: 'MIGRATION_SESSION_NOT_FOUND', message: 'Session not found.' });
      }
      if (session.status === 'COMMITTED') {
        throw new ConflictException({
          code: 'MIGRATION_ALREADY_COMMITTED',
          message: 'This migration session has already been committed.',
        });
      }
      if (session.status === 'ROLLED_BACK') {
        throw new ConflictException({
          code: 'MIGRATION_ALREADY_ROLLED_BACK',
          message: 'Rolled-back migration sessions cannot be re-committed.',
        });
      }
      if (session.chunks.length === 0) {
        throw new BadRequestException({
          code: 'MIGRATION_NO_STAGED_DATA',
          message: 'No staged chunks found to commit.',
        });
      }

      const importedCounts = { medicines: 0, batches: 0, suppliers: 0, customers: 0 };
      const skuToMedicineId = new Map<string, string>();

      const existingMeds = await tx.tenantMedicine.findMany({
        where: { organizationId: ctx.organizationId },
        select: { id: true, localSku: true },
      });
      for (const m of existingMeds) {
        skuToMedicineId.set(m.localSku, m.id);
      }

      // 1. Suppliers
      for (const chunk of session.chunks.filter((c) => c.entityType === 'SUPPLIERS')) {
        const rows = Array.isArray(chunk.payloadJson) ? chunk.payloadJson : [];
        for (const raw of rows) {
          const parsed = migrationSupplierRowSchema.parse(raw);
          const existing = await tx.supplier.findFirst({
            where: { organizationId: ctx.organizationId, name: parsed.name },
          });
          if (!existing) {
            const supId = generateUuidV7();
            await tx.supplier.create({
              data: {
                id: supId,
                organizationId: ctx.organizationId,
                name: parsed.name,
                gstin: parsed.gstin ?? null,
                phone: parsed.phone ?? null,
                stateCode: parsed.stateCode,
                outstandingBalance: parsed.outstandingBalance,
              },
            });
            await tx.migrationImportedRecord.create({
              data: {
                id: generateUuidV7(),
                organizationId: ctx.organizationId,
                sessionId,
                entityType: 'SUPPLIER',
                targetId: supId,
              },
            });
            importedCounts.suppliers += 1;
          }
        }
      }

      // 2. Customers
      for (const chunk of session.chunks.filter((c) => c.entityType === 'CUSTOMERS')) {
        const rows = Array.isArray(chunk.payloadJson) ? chunk.payloadJson : [];
        for (const raw of rows) {
          const parsed = migrationCustomerRowSchema.parse(raw);
          const phoneHash = this.crypto.sha256Hex(parsed.phone);
          const existing = await tx.customer.findFirst({
            where: { organizationId: ctx.organizationId, phoneHash },
          });
          if (!existing) {
            const custId = generateUuidV7();
            await tx.customer.create({
              data: {
                id: custId,
                organizationId: ctx.organizationId,
                fullName: parsed.fullName,
                phoneEncrypted: this.crypto.encryptField(parsed.phone),
                phoneHash,
                address: parsed.address ?? null,
                dpdpTransactionalConsent: true,
                dpdpMarketingConsent: false,
                consentNoticeVersion: 'v1.0-MIGRATION',
              },
            });
            await tx.migrationImportedRecord.create({
              data: {
                id: generateUuidV7(),
                organizationId: ctx.organizationId,
                sessionId,
                entityType: 'CUSTOMER',
                targetId: custId,
              },
            });
            importedCounts.customers += 1;
          }
        }
      }

      // 3. Medicines
      for (const chunk of session.chunks.filter((c) => c.entityType === 'MEDICINES')) {
        const rows = Array.isArray(chunk.payloadJson) ? chunk.payloadJson : [];
        for (const raw of rows) {
          const parsed = migrationMedicineRowSchema.parse(raw);
          if (!skuToMedicineId.has(parsed.localSku)) {
            const medId = generateUuidV7();
            await tx.tenantMedicine.create({
              data: {
                id: medId,
                organizationId: ctx.organizationId,
                localSku: parsed.localSku,
                brandName: parsed.brandName,
                genericComposition: parsed.genericComposition,
                manufacturerName: parsed.manufacturerName ?? null,
                hsnCode: parsed.hsnCode,
                gstRate: parsed.gstRate,
                scheduleClass: parsed.scheduleClass,
              },
            });
            await tx.migrationImportedRecord.create({
              data: {
                id: generateUuidV7(),
                organizationId: ctx.organizationId,
                sessionId,
                entityType: 'MEDICINE',
                targetId: medId,
              },
            });
            skuToMedicineId.set(parsed.localSku, medId);
            importedCounts.medicines += 1;
          }
        }
      }

      // 4. Batches + Opening Stock Movements
      for (const chunk of session.chunks.filter((c) => c.entityType === 'BATCHES')) {
        const rows = Array.isArray(chunk.payloadJson) ? chunk.payloadJson : [];
        for (const raw of rows) {
          const parsed = migrationBatchRowSchema.parse(raw);
          const medId = skuToMedicineId.get(parsed.localSku);
          if (!medId) continue;

          const existingBatch = await tx.inventoryBatch.findUnique({
            where: {
              branchId_tenantMedicineId_batchNumber: {
                branchId: session.branchId,
                tenantMedicineId: medId,
                batchNumber: parsed.batchNumber,
              },
            },
          });
          if (!existingBatch) {
            const batchId = generateUuidV7();
            await tx.inventoryBatch.create({
              data: {
                id: batchId,
                organizationId: ctx.organizationId,
                branchId: session.branchId,
                tenantMedicineId: medId,
                batchNumber: parsed.batchNumber,
                expiryDate: new Date(`${parsed.expiryDate}T00:00:00.000Z`),
                mrp: parsed.mrp,
                purchaseRate: parsed.purchaseRate,
                currentQtyUnits: parsed.qtyUnits,
              },
            });
            if (parsed.qtyUnits > 0) {
              await tx.stockMovement.create({
                data: {
                  id: generateUuidV7(),
                  organizationId: ctx.organizationId,
                  branchId: session.branchId,
                  batchId,
                  movementType: 'OPENING',
                  qtyDeltaUnits: parsed.qtyUnits,
                  balanceAfterUnits: parsed.qtyUnits,
                  unitCost: parsed.purchaseRate,
                  referenceType: 'MIGRATION_SESSION',
                  referenceId: sessionId,
                  reasonCode: `Imported from ${session.sourceSoftware}`,
                  actorUserId: ctx.userId,
                },
              });
            }
            await tx.migrationImportedRecord.create({
              data: {
                id: generateUuidV7(),
                organizationId: ctx.organizationId,
                sessionId,
                entityType: 'BATCH',
                targetId: batchId,
              },
            });
            importedCounts.batches += 1;
          }
        }
      }

      await tx.migrationStagingChunk.updateMany({
        where: { sessionId },
        data: { status: 'COMMITTED' },
      });

      await tx.migrationSession.update({
        where: { id: sessionId },
        data: {
          importedCountsJson: importedCounts as unknown as object,
          status: 'COMMITTED',
          committedAt: new Date(),
        },
      });
    });

    await this.audit.record({
      actorDomain: 'TENANT',
      actorUserId: ctx.userId,
      organizationId: ctx.organizationId,
      branchId: ctx.branchId,
      action: 'MIGRATION_COMMITTED',
      resourceType: 'migration_session',
      resourceId: sessionId,
      correlationId: sessionId,
    });

    return this.getReconciliation(ctx.organizationId, sessionId);
  }

  async rollbackMigration(
    ctx: { organizationId: string; branchId: string; userId: string },
    sessionId: string,
  ): Promise<MigrationReconciliationReport> {
    await this.prisma.withTenant(ctx.organizationId, async (tx) => {
      const session = await tx.migrationSession.findUnique({ where: { id: sessionId } });
      if (!session) {
        throw new NotFoundException({ code: 'MIGRATION_SESSION_NOT_FOUND', message: 'Session not found.' });
      }
      if (session.status !== 'COMMITTED') {
        throw new ConflictException({
          code: 'MIGRATION_NOT_COMMITTED',
          message: 'Only committed migrations can be rolled back.',
        });
      }

      const imported = await tx.migrationImportedRecord.findMany({
        where: { organizationId: ctx.organizationId, sessionId },
      });

      const batchIds = imported.filter((r) => r.entityType === 'BATCH').map((r) => r.targetId);
      if (batchIds.length > 0) {
        const usedInSales = await tx.salesInvoiceItem.count({
          where: { organizationId: ctx.organizationId, batchId: { in: batchIds } },
        });
        if (usedInSales > 0) {
          throw new ConflictException({
            code: 'MIGRATION_ROLLBACK_BLOCKED',
            message: 'Cannot rollback after POS sales have been billed against migrated batches.',
          });
        }

        // Append immutable reversal movements & zero out imported batches (preserves append-only stock_movements)
        const batches = await tx.inventoryBatch.findMany({
          where: { organizationId: ctx.organizationId, id: { in: batchIds } },
        });
        for (const b of batches) {
          if (b.currentQtyUnits > 0) {
            await tx.stockMovement.create({
              data: {
                id: generateUuidV7(),
                organizationId: ctx.organizationId,
                branchId: b.branchId,
                batchId: b.id,
                movementType: 'ADJUSTMENT_AUDIT',
                qtyDeltaUnits: -b.currentQtyUnits,
                balanceAfterUnits: 0,
                unitCost: b.purchaseRate,
                referenceType: 'MIGRATION_ROLLBACK',
                referenceId: sessionId,
                reasonCode: 'One-click migration rollback',
                actorUserId: ctx.userId,
              },
            });
          }
          await tx.inventoryBatch.update({
            where: { id: b.id },
            data: {
              currentQtyUnits: 0,
              isQuarantined: true,
              quarantineReason: 'MIGRATION_ROLLED_BACK',
            },
          });
        }
      }

      const medIds = imported.filter((r) => r.entityType === 'MEDICINE').map((r) => r.targetId);
      if (medIds.length > 0) {
        await tx.tenantMedicine.updateMany({
          where: { organizationId: ctx.organizationId, id: { in: medIds } },
          data: { isActive: false },
        });
      }

      const supIds = imported.filter((r) => r.entityType === 'SUPPLIER').map((r) => r.targetId);
      if (supIds.length > 0) {
        await tx.supplier.deleteMany({
          where: { organizationId: ctx.organizationId, id: { in: supIds } },
        });
      }

      const custIds = imported.filter((r) => r.entityType === 'CUSTOMER').map((r) => r.targetId);
      if (custIds.length > 0) {
        await tx.customer.deleteMany({
          where: { organizationId: ctx.organizationId, id: { in: custIds } },
        });
      }

      await tx.migrationStagingChunk.updateMany({
        where: { sessionId },
        data: { status: 'ROLLED_BACK' },
      });

      await tx.migrationSession.update({
        where: { id: sessionId },
        data: {
          status: 'ROLLED_BACK',
          rolledBackAt: new Date(),
          importedCountsJson: { medicines: 0, batches: 0, suppliers: 0, customers: 0 },
        },
      });
    });

    await this.audit.record({
      actorDomain: 'TENANT',
      actorUserId: ctx.userId,
      organizationId: ctx.organizationId,
      branchId: ctx.branchId,
      action: 'MIGRATION_ROLLED_BACK',
      resourceType: 'migration_session',
      resourceId: sessionId,
      correlationId: sessionId,
    });

    return this.getReconciliation(ctx.organizationId, sessionId);
  }
}
