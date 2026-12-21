import { ForbiddenException, Injectable } from '@nestjs/common';
import type { AiCitation, AiQueryIntent, AiQueryResponse, PermissionKey } from '@medrishi/types';
import { generateUuidV7 } from '@medrishi/shared';
import type { AiQueryInput } from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import { LlmRouterService } from './llm-router.service.js';
import { DiseaseReferenceService, NON_PRESCRIPTIVE_NOTICE } from './disease-reference.service.js';
import { SmartBiService } from './smart-bi.service.js';

export interface AiCallerContext {
  organizationId: string;
  branchId: string;
  userId: string;
  permissions: string[];
  allowedBranchIds: string[];
}

@Injectable()
export class AiAssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly llmRouter: LlmRouterService,
    private readonly diseaseReference: DiseaseReferenceService,
    private readonly smartBi: SmartBiService,
  ) {}

  classifyIntent(query: string): AiQueryIntent {
    const q = query.toLowerCase();
    if (/(out of stock|zero stock|unavailable|finished stock)/.test(q)) return 'OUT_OF_STOCK';
    if (/(low stock|reorder|running low|shortage)/.test(q)) return 'LOW_STOCK';
    if (/(expir|near expiry|next 60|next 30|next 90)/.test(q)) return 'EXPIRING_STOCK';
    if (/(dead stock|slow moving|not sold|unsold)/.test(q)) return 'DEAD_STOCK';
    if (/(other branch|another branch|branches|branch stock)/.test(q)) return 'BRANCH_STOCK';
    if (/(supplier|payable|outstanding|due to)/.test(q)) return 'SUPPLIER_PAYABLES';
    if (/(top selling|best selling|highest sales|profit|margin)/.test(q)) return 'TOP_SELLING';
    if (/(sales|revenue|yesterday|today|monthly|billing)/.test(q)) return 'SALES_SUMMARY';
    if (/(diabetes|hypertension|asthma|gastro|disease|condition|treatment|guideline)/.test(q)) {
      return 'DISEASE_REFERENCE';
    }
    if (/(composition|salt|schedule|nppa|cdsco|nlem|medicine|warning|monograph)/.test(q)) {
      return 'MEDICINE_REFERENCE';
    }
    return 'GENERAL_FALLBACK';
  }

  private assertPermission(permissions: string[], required: PermissionKey[], intent: AiQueryIntent) {
    const ok = required.some((p) => permissions.includes(p));
    if (!ok) {
      throw new ForbiddenException({
        code: 'AI_PERMISSION_DENIED',
        message: `Your role lacks the required permission (${required.join(' or ')}) to query ${intent}.`,
      });
    }
  }

  async queryAssistant(ctx: AiCallerContext, dto: AiQueryInput): Promise<AiQueryResponse> {
    const branchId = dto.branchId ?? ctx.branchId;
    if (!ctx.allowedBranchIds.includes(branchId)) {
      throw new ForbiddenException({
        code: 'BRANCH_ACCESS_DENIED',
        message: 'You are not authorized to query this branch.',
      });
    }

    const intent = this.classifyIntent(dto.query);
    const citations: AiCitation[] = [];
    let structuredData: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
    let fallbackAnswer = '';
    let confidenceScore = 0.94;
    let safetyDisclaimer: string | undefined;

    if (intent === 'OUT_OF_STOCK' || intent === 'LOW_STOCK') {
      this.assertPermission(ctx.permissions, ['inventory.view'], intent);
      const rows = await this.prisma.withTenant(ctx.organizationId, async (tx) => {
        const meds = await tx.tenantMedicine.findMany({
          where: { organizationId: ctx.organizationId, isActive: true },
          include: {
            batches: {
              where: {
                organizationId: ctx.organizationId,
                branchId,
                isQuarantined: false,
                expiryDate: { gt: new Date() },
              },
              select: { currentQtyUnits: true },
            },
          },
        });
        return meds
          .map((m) => {
            const qty = m.batches.reduce((s, b) => s + b.currentQtyUnits, 0);
            return {
              tenantMedicineId: m.id,
              brandName: m.brandName,
              genericComposition: m.genericComposition,
              availableUnits: qty,
              reorderLevel: m.minStockLevel,
            };
          })
          .filter((r) =>
            intent === 'OUT_OF_STOCK' ? r.availableUnits === 0 : r.availableUnits > 0 && r.availableUnits <= r.reorderLevel,
          )
          .slice(0, 25);
      });
      structuredData = rows;
      citations.push({
        sourceType: 'TENANT_INVENTORY',
        label: `Branch Inventory Batches (${rows.length} matching medicines)`,
        referenceId: branchId,
        verified: true,
      });
      fallbackAnswer =
        rows.length === 0
          ? `No ${intent === 'OUT_OF_STOCK' ? 'out-of-stock' : 'low-stock'} medicines were found in this branch.`
          : `Found ${rows.length} ${intent === 'OUT_OF_STOCK' ? 'out-of-stock' : 'low-stock'} medicine(s): ${rows
              .slice(0, 5)
              .map((r) => `${r.brandName} (${r.availableUnits} units)`)
              .join(', ')}.`;
    } else if (intent === 'EXPIRING_STOCK') {
      this.assertPermission(ctx.permissions, ['inventory.view'], intent);
      const daysMatch = dto.query.match(/(\d+)\s*day/i);
      const days = daysMatch ? Math.min(365, Math.max(7, Number(daysMatch[1]))) : 60;
      const cutoff = new Date(Date.now() + days * 86_400_000);
      const rows = await this.prisma.withTenant(ctx.organizationId, async (tx) => {
        const batches = await tx.inventoryBatch.findMany({
          where: {
            organizationId: ctx.organizationId,
            branchId,
            currentQtyUnits: { gt: 0 },
            expiryDate: { lte: cutoff, gte: new Date() },
          },
          include: { medicine: { select: { brandName: true } } },
          orderBy: { expiryDate: 'asc' },
          take: 25,
        });
        return batches.map((b) => ({
          batchId: b.id,
          brandName: b.medicine.brandName,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate.toISOString().slice(0, 10),
          availableUnits: b.currentQtyUnits,
        }));
      });
      structuredData = rows;
      citations.push({
        sourceType: 'TENANT_INVENTORY',
        label: `Batches Expiring Within ${days} Days`,
        referenceId: branchId,
        verified: true,
      });
      fallbackAnswer =
        rows.length === 0
          ? `No active batches are expiring within the next ${days} days.`
          : `Found ${rows.length} batch(es) expiring within ${days} days: ${rows
              .slice(0, 5)
              .map((r) => `${r.brandName} [${r.batchNumber}] (${r.expiryDate})`)
              .join(', ')}.`;
    } else if (intent === 'DEAD_STOCK') {
      this.assertPermission(ctx.permissions, ['inventory.view', 'reports.view'], intent);
      const bi = await this.smartBi.getSmartBiDashboard(ctx.organizationId, branchId);
      structuredData = bi.deadStock as unknown as Array<Record<string, unknown>>;
      citations.push({
        sourceType: 'TENANT_INVENTORY',
        label: '60-Day Zero-Sale Stock Analysis',
        referenceId: branchId,
        verified: true,
      });
      const topDead = bi.deadStock[0];
      fallbackAnswer = !topDead
        ? 'No dead stock detected over the last 60 days.'
        : `Detected ${bi.deadStock.length} dead-stock item(s) with zero sales in 60 days. Top value: ${topDead.brandName} (INR ${topDead.stockValueAtCost}).`;
    } else if (intent === 'BRANCH_STOCK') {
      this.assertPermission(ctx.permissions, ['inventory.view'], intent);
      const rows = await this.prisma.withTenant(ctx.organizationId, async (tx) => {
        const batches = await tx.inventoryBatch.findMany({
          where: {
            organizationId: ctx.organizationId,
            branchId: { in: ctx.allowedBranchIds },
            currentQtyUnits: { gt: 0 },
            isQuarantined: false,
          },
          include: {
            branch: { select: { name: true, code: true } },
            medicine: { select: { brandName: true } },
          },
          take: 30,
        });
        return batches.map((b) => ({
          branchCode: b.branch.code,
          branchName: b.branch.name,
          brandName: b.medicine.brandName,
          batchNumber: b.batchNumber,
          availableUnits: b.currentQtyUnits,
        }));
      });
      structuredData = rows;
      citations.push({
        sourceType: 'TENANT_INVENTORY',
        label: 'Authorized Multi-Branch Stock Snapshot',
        verified: true,
      });
      fallbackAnswer = `Retrieved ${rows.length} active stock batch record(s) across your authorized branches.`;
    } else if (intent === 'SALES_SUMMARY' || intent === 'TOP_SELLING') {
      this.assertPermission(ctx.permissions, ['reports.view', 'sales.view'], intent);
      if (intent === 'TOP_SELLING') {
        const bi = await this.smartBi.getSmartBiDashboard(ctx.organizationId, branchId);
        structuredData = bi.topProfitableProducts as unknown as Array<Record<string, unknown>>;
        citations.push({
          sourceType: 'TENANT_SALES',
          label: '30-Day Sales & Gross Margin Ledger',
          referenceId: branchId,
          verified: true,
        });
        const topProf = bi.topProfitableProducts[0];
        fallbackAnswer = !topProf
          ? 'No finalized sales found in the last 30 days.'
          : `Top product by gross profit (30d): ${topProf.brandName} — Revenue INR ${topProf.revenue}, Gross Profit INR ${topProf.grossProfit} (${topProf.grossMarginPct}%).`;
      } else {
        const start30d = new Date(Date.now() - 30 * 86_400_000);
        const startToday = new Date();
        startToday.setHours(0, 0, 0, 0);
        const summary = await this.prisma.withTenant(ctx.organizationId, async (tx) => {
          const invoices = await tx.salesInvoice.findMany({
            where: {
              organizationId: ctx.organizationId,
              branchId,
              billedAt: { gte: start30d },
            },
            select: { grandTotal: true, billedAt: true },
          });
          const todayTotal = invoices
            .filter((i) => i.billedAt >= startToday)
            .reduce((s, i) => s + Number(i.grandTotal), 0);
          const monthTotal = invoices.reduce((s, i) => s + Number(i.grandTotal), 0);
          return {
            todaySalesInr: Number(todayTotal.toFixed(2)),
            last30DaysSalesInr: Number(monthTotal.toFixed(2)),
            invoiceCount30d: invoices.length,
          };
        });
        structuredData = summary;
        citations.push({
          sourceType: 'TENANT_SALES',
          label: 'Branch POS Sales Invoices (30d)',
          referenceId: branchId,
          verified: true,
        });
        fallbackAnswer = `Today's sales: INR ${summary.todaySalesInr}. Last 30 days: INR ${summary.last30DaysSalesInr} across ${summary.invoiceCount30d} invoice(s).`;
      }
    } else if (intent === 'SUPPLIER_PAYABLES') {
      this.assertPermission(ctx.permissions, ['purchase.view', 'reports.view'], intent);
      const rows = await this.prisma.withTenant(ctx.organizationId, async (tx) => {
        const suppliers = await tx.supplier.findMany({
          where: { organizationId: ctx.organizationId },
          select: {
            id: true,
            name: true,
            outstandingBalance: true,
          },
        });
        return suppliers
          .map((s) => ({
            supplierId: s.id,
            supplierName: s.name,
            outstandingBalance: Number(s.outstandingBalance),
          }))
          .filter((r) => r.outstandingBalance > 0);
      });
      structuredData = rows;
      citations.push({
        sourceType: 'TENANT_PURCHASES',
        label: 'Supplier GRN & Payment Ledger',
        verified: true,
      });
      fallbackAnswer =
        rows.length === 0
          ? 'No outstanding supplier payables recorded.'
          : `Found ${rows.length} supplier(s) with outstanding balances totaling INR ${rows
              .reduce((s, r) => s + r.outstandingBalance, 0)
              .toFixed(2)}.`;
    } else if (intent === 'DISEASE_REFERENCE') {
      const conditions = await this.diseaseReference.searchConditions(
        dto.query.replace(/explain|show|about|treatment|for|what is/gi, '').trim() || undefined,
      );
      structuredData = conditions as unknown as Array<Record<string, unknown>>;
      safetyDisclaimer = NON_PRESCRIPTIVE_NOTICE;
      for (const c of conditions.slice(0, 3)) {
        citations.push({
          sourceType: 'DISEASE_REFERENCE',
          label: `${c.name} (${c.sourceReference})`,
          referenceId: c.id,
          verified: c.isVerified,
        });
      }
      const firstCond = conditions[0];
      fallbackAnswer = !firstCond
        ? 'No verified educational disease reference matched your query. Please consult standard ICMR/WHO clinical guidelines.'
        : `${firstCond.name} (${firstCond.icd10Code ?? 'Ref'}): ${firstCond.summary} Educational medication classes: ${firstCond.medicineCategories.slice(0, 3).join('; ')}.`;
    } else if (intent === 'MEDICINE_REFERENCE') {
      this.assertPermission(ctx.permissions, ['medicine.view'], intent);
      const [monographs, packs] = await Promise.all([
        this.diseaseReference.searchMonographs(dto.query),
        this.prisma.client.medicinePack.findMany({
          where: {
            product: {
              OR: [
                { brandName: { contains: dto.query.split(' ').slice(-1)[0] ?? '', mode: 'insensitive' } },
                { formulation: { compositionSummary: { contains: dto.query.split(' ').slice(-1)[0] ?? '', mode: 'insensitive' } } },
              ],
            },
          },
          include: {
            product: {
              include: { formulation: true, manufacturer: true },
            },
          },
          take: 5,
        }),
      ]);
      structuredData = {
        monographs: monographs.map((m) => ({ title: m.title, sourceName: m.sourceName, content: m.content })),
        catalogMatches: packs.map((p) => ({
          brandName: p.product.brandName,
          composition: p.product.formulation.compositionSummary,
          scheduleClass: p.product.scheduleClass,
          manufacturer: p.product.manufacturer.legalName,
          mrpReference: p.mrpReference ? Number(p.mrpReference) : null,
        })),
      };
      for (const m of monographs.slice(0, 3)) {
        citations.push({
          sourceType: 'REGULATORY_MONOGRAPH',
          label: `${m.title} (${m.sourceName})`,
          referenceId: m.id,
          verified: true,
        });
      }
      for (const p of packs.slice(0, 3)) {
        citations.push({
          sourceType: 'GLOBAL_CATALOG',
          label: `${p.product.brandName} — ${p.product.formulation.compositionSummary}`,
          referenceId: p.id,
          verified: p.product.verificationStatus === 'VERIFIED',
        });
      }
      const firstMonograph = monographs[0];
      const firstPack = packs[0];
      fallbackAnswer = firstMonograph
        ? `${firstMonograph.title}: ${firstMonograph.content}`
        : firstPack
          ? `${firstPack.product.brandName} contains ${firstPack.product.formulation.compositionSummary} (Schedule ${firstPack.product.scheduleClass}).`
          : 'No verified regulatory monograph or catalog record matched that exact medicine query.';
    } else {
      confidenceScore = 0.65;
      const monographs = await this.diseaseReference.searchMonographs('');
      structuredData = {
        supportedQueries: [
          'Which medicines are out of stock?',
          'Which medicines expire in the next 60 days?',
          'Show dead stock items',
          'What are our last 30 days sales?',
          'Show outstanding supplier payables',
          'Explain Type 2 Diabetes Mellitus guidelines',
          'Explain CDSCO Schedule H1 compliance',
        ],
      };
      if (monographs[0]) {
        citations.push({
          sourceType: 'REGULATORY_MONOGRAPH',
          label: monographs[0].title,
          referenceId: monographs[0].id,
          verified: true,
        });
      }
      fallbackAnswer =
        'I can answer permission-scoped questions about branch inventory, expiring batches, dead stock, sales & profitability, supplier payables, verified catalog medicines, and educational disease references.';
    }

    const llmRes = await this.llmRouter.synthesizeGroundedAnswer({
      query: dto.query,
      intent,
      factsJson: structuredData,
      fallbackAnswer,
    });

    const queryId = generateUuidV7();
    const createdAt = new Date();

    await this.prisma.withTenant(ctx.organizationId, async (tx) => {
      await tx.aiQueryLog.create({
        data: {
          id: queryId,
          organizationId: ctx.organizationId,
          branchId,
          userId: ctx.userId,
          queryText: dto.query,
          intent,
          providerUsed: llmRes.providerUsed,
          answerText: llmRes.text,
          citationsJson: citations as unknown as object,
          confidenceScore,
          createdAt,
        },
      });
    });

    await this.auditService.record({
      actorDomain: 'TENANT',
      organizationId: ctx.organizationId,
      branchId,
      actorUserId: ctx.userId,
      action: 'AI_ASSISTANT_QUERY',
      resourceType: 'ai_query_log',
      resourceId: queryId,
      correlationId: queryId,
      metadata: { intent, providerUsed: llmRes.providerUsed },
    });

    return {
      queryId,
      intent,
      providerUsed: llmRes.providerUsed,
      confidenceScore,
      answer: llmRes.text,
      citations,
      structuredData,
      safetyDisclaimer,
      createdAt: createdAt.toISOString(),
    };
  }

  async listQueryHistory(organizationId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      return tx.aiQueryLog.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      });
    });
  }
}
