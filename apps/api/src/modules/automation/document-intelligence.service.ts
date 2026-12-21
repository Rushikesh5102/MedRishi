import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { generateUuidV7, roundMoney } from '@medrishi/shared';
import type { ExtractedInvoiceLineItem, TenantSessionProfile } from '@medrishi/types';
import type { ApproveDocumentToGrnInput } from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';
import { PurchasesCustomersService } from '../pharmacy/purchases-customers.service.js';

@Injectable()
export class DocumentIntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly purchasesService: PurchasesCustomersService,
  ) {}

  async ingestDocument(
    profile: TenantSessionProfile,
    branchId: string,
    params: {
      documentType: 'PURCHASE_INVOICE' | 'PRESCRIPTION' | 'DELIVERY_NOTE' | 'SUPPLIER_STATEMENT' | 'PAYMENT_RECEIPT';
      sourceChannel: 'MANUAL_UPLOAD' | 'EMAIL_FORWARD' | 'GMAIL_OAUTH';
      fileName: string;
      mimeType: string;
      contentBuffer: Buffer;
      senderEmail?: string;
    },
    meta: RequestMeta,
  ) {
    if (params.contentBuffer.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_FILE', message: 'Uploaded document is empty' });
    }
    if (params.contentBuffer.length > 10 * 1024 * 1024) {
      throw new BadRequestException({ code: 'FILE_TOO_LARGE', message: 'Maximum file size is 10 MB' });
    }

    const contentSha256 = createHash('sha256').update(params.contentBuffer).digest('hex');

    // Duplicate invoice / attachment detection
    const duplicate = await this.prisma.withTenant(profile.organizationId, (tx) =>
      tx.documentIngestionJob.findUnique({
        where: {
          organizationId_contentSha256: {
            organizationId: profile.organizationId,
            contentSha256,
          },
        },
      }),
    );
    if (duplicate) {
      throw new ConflictException({
        code: 'DUPLICATE_DOCUMENT_DETECTED',
        message: `Document already ingested as job ${duplicate.id} (${duplicate.fileName})`,
      });
    }

    let ocrEngine = 'native-csv-parser';
    let overallConfidence = 0.96;
    let rawItems: ExtractedInvoiceLineItem[] = [];
    const warnings: string[] = [];

    const lowerName = params.fileName.toLowerCase();
    const isCsv = lowerName.endsWith('.csv') || params.mimeType === 'text/csv';

    if (isCsv) {
      rawItems = this.parseCsvInvoice(params.contentBuffer.toString('utf8'));
      if (rawItems.length === 0) {
        overallConfidence = 0.4;
        warnings.push('No invoice rows could be parsed from CSV.');
      }
    } else {
      const ocrUrl = process.env.OCR_SERVICE_URL?.trim();
      if (!ocrUrl) {
        throw new ServiceUnavailableException({
          code: 'OCR_SIDECAR_NOT_CONFIGURED',
          message:
            'Binary PDF/Image OCR requires OCR_SERVICE_URL (Python PaddleOCR service) to be running and configured. CSV invoices are supported natively.',
        });
      }
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(params.contentBuffer)], { type: params.mimeType }), params.fileName);
      form.append('document_type', params.documentType);

      const res = await fetch(`${ocrUrl}/ocr/extract`, { method: 'POST', body: form });
      if (!res.ok) {
        throw new ServiceUnavailableException({
          code: 'OCR_SIDECAR_FAILED',
          message: `OCR sidecar returned status ${res.status}`,
        });
      }
      const ocrData = (await res.json()) as {
        ocrEngine: string;
        overallConfidence: number;
        items?: ExtractedInvoiceLineItem[];
      };
      ocrEngine = ocrData.ocrEngine;
      overallConfidence = ocrData.overallConfidence;
      rawItems = ocrData.items ?? [];
    }

    // Match extracted medicine names against Tenant Medicine Master & Verified Global Catalog
    const matchedItems = await this.matchExtractedItems(profile.organizationId, rawItems);
    for (const item of matchedItems) {
      if (item.confidence < 0.85) {
        warnings.push(`Low extraction confidence (${item.confidence}) for "${item.rawMedicineName}"`);
      }
      if (!item.mathValid) {
        warnings.push(`Line math mismatch on "${item.rawMedicineName}" — manual review required`);
      }
      if (!item.matchedTenantMedicineId) {
        warnings.push(`Unknown medicine "${item.rawMedicineName}" — map or create SKU before posting GRN`);
      }
      if (item.batchNumber === 'PENDING') {
        warnings.push(`Missing batch number for "${item.rawMedicineName}" — verify physical strip/invoice before approval`);
      }
      if (item.expiryDate === '2028-12-31' && item.confidence < 0.9) {
        warnings.push(`Missing/unverified expiry date for "${item.rawMedicineName}" — verify before approval`);
      }
    }

    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const job = await tx.documentIngestionJob.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          branchId,
          documentType: params.documentType,
          sourceChannel: params.sourceChannel,
          fileName: params.fileName,
          mimeType: params.mimeType,
          contentSha256,
          senderEmail: params.senderEmail ?? null,
          status: 'NEEDS_REVIEW',
          ocrEngine,
          overallConfidence,
          extractedJson: { items: matchedItems } as unknown as object,
          warningsJson: warnings,
          submittedByUserId: profile.userId,
        },
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'DOCUMENT_INGESTED_FOR_REVIEW',
          resourceType: 'document_ingestion_job',
          resourceId: job.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            documentType: params.documentType,
            sourceChannel: params.sourceChannel,
            itemCount: matchedItems.length,
            warningCount: warnings.length,
          },
        },
        tx,
      );

      return this.serializeJob(job);
    });
  }

  async listJobs(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const rows = await tx.documentIngestionJob.findMany({
        where: { organizationId, branchId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map((r) => this.serializeJob(r));
    });
  }

  async approveToGrn(
    profile: TenantSessionProfile,
    branchId: string,
    jobId: string,
    input: ApproveDocumentToGrnInput,
    meta: RequestMeta,
  ) {
    const job = await this.prisma.withTenant(profile.organizationId, (tx) =>
      tx.documentIngestionJob.findFirst({
        where: { id: jobId, organizationId: profile.organizationId, branchId },
      }),
    );
    if (!job) {
      throw new NotFoundException({ code: 'DOCUMENT_JOB_NOT_FOUND', message: 'Document job not found' });
    }
    if (job.status === 'APPROVED_TO_GRN') {
      throw new ConflictException({ code: 'DOCUMENT_ALREADY_APPROVED', message: 'Document already posted to GRN' });
    }

    const unmapped = input.items.filter((i) => !i.matchedTenantMedicineId);
    if (unmapped.length > 0) {
      throw new BadRequestException({
        code: 'UNMAPPED_MEDICINES',
        message: `All line items must be mapped to a Tenant Medicine before posting GRN (${unmapped.map((u) => u.rawMedicineName).join(', ')})`,
      });
    }

    const grn = (await this.purchasesService.createGrn(
      profile,
      branchId,
      {
        supplierId: input.supplierId,
        supplierInvoiceNo: input.supplierInvoiceNo,
        supplierInvoiceDate: input.supplierInvoiceDate,
        items: input.items.map((i) => ({
          tenantMedicineId: i.matchedTenantMedicineId!,
          batchNumber: i.batchNumber,
          expiryDate: i.expiryDate,
          billedQtyUnits: i.billedQtyUnits,
          freeQtyUnits: i.freeQtyUnits,
          purchaseRatePerUnit: i.purchaseRatePerUnit,
          mrpPerUnit: i.mrpPerUnit,
          discountPct: i.discountPct,
          gstRate: i.gstRate,
        })),
      },
      `DOC-GRN-${job.id}`,
      meta,
    )) as { id: string; grnNumber: string };

    const updatedJob = await this.prisma.withTenant(profile.organizationId, async (tx) => {
      const updated = await tx.documentIngestionJob.update({
        where: { id: jobId },
        data: {
          status: 'APPROVED_TO_GRN',
          approvedGrnId: grn.id,
          reviewedByUserId: profile.userId,
          reviewedAt: new Date(),
        },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'DOCUMENT_APPROVED_TO_GRN',
          resourceType: 'document_ingestion_job',
          resourceId: jobId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { grnId: grn.id, grnNumber: grn.grnNumber },
        },
        tx,
      );
      return updated;
    });

    return { job: this.serializeJob(updatedJob), grn };
  }

  private async matchExtractedItems(
    organizationId: string,
    items: ExtractedInvoiceLineItem[],
  ): Promise<ExtractedInvoiceLineItem[]> {
    const tenantMeds = await this.prisma.withTenant(organizationId, (tx) =>
      tx.tenantMedicine.findMany({ where: { organizationId, isActive: true } }),
    );
    const catalogPacks = await this.prisma.client.medicinePack.findMany({
      where: { product: { verificationStatus: 'VERIFIED' } },
      include: { product: { select: { brandName: true } } },
      take: 500,
    });

    return items.map((item) => {
      const needle = item.rawMedicineName.trim().toLowerCase();
      const tm = tenantMeds.find(
        (m) =>
          m.brandName.toLowerCase() === needle ||
          m.brandName.toLowerCase().includes(needle) ||
          needle.includes(m.brandName.toLowerCase()),
      );
      const cp = catalogPacks.find(
        (p) =>
          p.product.brandName.toLowerCase() === needle ||
          p.product.brandName.toLowerCase().includes(needle),
      );

      return {
        ...item,
        matchedTenantMedicineId: tm?.id ?? null,
        matchedCatalogPackId: tm?.catalogPackId ?? cp?.id ?? null,
        matchedBrandName: tm?.brandName ?? cp?.product.brandName ?? null,
      };
    });
  }

  private parseCsvInvoice(csvText: string): ExtractedInvoiceLineItem[] {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];

    const headers = lines[0]!.split(',').map((h) => h.trim().toLowerCase());
    const out: ExtractedInvoiceLineItem[] = [];

    for (let idx = 1; idx < lines.length; idx++) {
      const cols = lines[idx]!.split(',').map((c) => c.trim());
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = cols[i] ?? '';
      });
      const rawMedicineName = row['medicine'] || row['item'] || row['product'] || '';
      if (!rawMedicineName) continue;

      const billedQtyUnits = Math.max(1, parseInt(row['qty'] || row['billed_qty'] || '1', 10) || 1);
      const freeQtyUnits = Math.max(0, parseInt(row['free'] || row['free_qty'] || '0', 10) || 0);
      const purchaseRatePerUnit = Number(row['rate'] || row['purchase_rate'] || '0') || 0;
      const mrpPerUnit = Number(row['mrp'] || purchaseRatePerUnit || '1') || 1;
      const discountPct = Number(row['discount'] || row['discount_pct'] || '0') || 0;
      const gstRate = Number(row['gst'] || row['gst_rate'] || '12') || 12;
      const expectedTotal = roundMoney(
        billedQtyUnits * purchaseRatePerUnit * (1 - discountPct / 100) * (1 + gstRate / 100),
      );
      const lineTotal = row['total'] ? Number(row['total']) : expectedTotal;
      const mathValid = Math.abs(expectedTotal - lineTotal) <= 1.5;

      out.push({
        rawMedicineName,
        batchNumber: (row['batch'] || row['batch_no'] || 'PENDING').toUpperCase(),
        expiryDate: row['expiry'] || row['expiry_date'] || '2028-12-31',
        billedQtyUnits,
        freeQtyUnits,
        purchaseRatePerUnit,
        mrpPerUnit,
        discountPct,
        gstRate,
        lineTotal,
        confidence: row['batch'] && row['expiry'] ? 0.96 : 0.78,
        mathValid,
      });
    }
    return out;
  }

  private serializeJob(job: {
    id: string;
    documentType: string;
    sourceChannel: string;
    fileName: string;
    mimeType: string;
    contentSha256: string;
    senderEmail: string | null;
    status: string;
    ocrEngine: string | null;
    overallConfidence: unknown;
    extractedJson: unknown;
    warningsJson: unknown;
    approvedGrnId: string | null;
    createdAt: Date;
    reviewedAt: Date | null;
  }) {
    return {
      ...job,
      overallConfidence: job.overallConfidence ? Number(job.overallConfidence) : null,
      createdAt: job.createdAt.toISOString(),
      reviewedAt: job.reviewedAt?.toISOString() ?? null,
    };
  }
}
