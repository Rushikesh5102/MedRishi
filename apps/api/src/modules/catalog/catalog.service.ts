import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  computeCompositionSignature,
  generateUuidV7,
  normalizeInnName,
  standardizeStrength,
} from '@medrishi/shared';
import type { MedicineScheduleClass } from '@medrishi/types';
import type {
  ReviewCatalogCandidateInput,
  SubmitCatalogCandidateInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  getProviderStatus() {
    const drugSetuConfigured = Boolean(process.env.DRUGSETU_API_KEY?.trim());
    const mimsConfigured = Boolean(process.env.MIMS_API_KEY?.trim());
    return {
      providers: [
        {
          id: 'DRUGSETU',
          name: 'DrugSetu Commercial Indian Drug API',
          status: drugSetuConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
          notes: drugSetuConfigured
            ? 'API key detected; ingestion routes through human verification queue.'
            : 'Set DRUGSETU_API_KEY to enable authorized DrugSetu candidate sync.',
        },
        {
          id: 'MIMS_CIMS',
          name: 'MIMS / CIMS India Clinical Screening API',
          status: mimsConfigured ? 'CONFIGURED' : 'NOT_CONFIGURED',
          notes: mimsConfigured
            ? 'Clinical DDI/allergy API configured.'
            : 'Optional commercial clinical screening add-on (requires B2B licensing).',
        },
        {
          id: 'CDSCO_NPPA_CURATION',
          name: 'CDSCO / NPPA / NLEM Official Ingestion & Curation Queue',
          status: 'READY',
          notes: 'Accepts structured official records for human curator verification.',
        },
      ],
    };
  }

  async submitCandidate(
    input: SubmitCatalogCandidateInput,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const { signatureHash } = await computeCompositionSignature({
      ingredients: input.ingredients.map((i) => ({
        innName: i.innName,
        saltName: i.saltName ?? null,
        strengthValue: i.strengthValue,
        strengthUnit: i.strengthUnit,
      })),
      dosageForm: input.dosageForm,
      route: input.route,
      releaseCharacteristic: input.releaseCharacteristic,
    });

    try {
      return await this.prisma.withCatalogCuration(async (tx) => {
        const normalizedBrand = input.brandName.trim().toLowerCase().replace(/\s+/g, ' ');
        const existingFormulation = await tx.genericFormulation.findUnique({
          where: { compositionSignatureHash: signatureHash },
        });
        let duplicateProductId: string | null = null;
        if (existingFormulation) {
          const dup = await tx.medicineProduct.findFirst({
            where: {
              normalizedBrandName: normalizedBrand,
              formulationId: existingFormulation.id,
            },
            select: { id: true },
          });
          duplicateProductId = dup?.id ?? null;
        }

        const candidate = await tx.ingestionCandidate.create({
          data: {
            id: generateUuidV7(),
            sourceName: input.sourceName,
            sourceRecordId: input.sourceRecordId,
            brandName: input.brandName,
            compositionSignatureHash: signatureHash,
            payloadJson: input as unknown as object,
            duplicateProductId,
            status: 'PENDING_REVIEW',
            submittedByUserId: actorUserId,
          },
        });

        await this.audit.record(
          {
            actorDomain: 'PLATFORM',
            actorUserId,
            action: 'CATALOG_CANDIDATE_SUBMITTED',
            resourceType: 'ingestion_candidate',
            resourceId: candidate.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { sourceName: input.sourceName, brandName: input.brandName, duplicateDetected: Boolean(duplicateProductId) },
          },
          tx,
        );

        return candidate;
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({
          code: 'CANDIDATE_ALREADY_SUBMITTED',
          message: `Candidate ${input.sourceName}:${input.sourceRecordId} already exists`,
        });
      }
      throw err;
    }
  }

  async listCandidates(status?: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED') {
    return this.prisma.client.ingestionCandidate.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async reviewCandidate(
    candidateId: string,
    input: ReviewCatalogCandidateInput,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    return this.prisma.withCatalogCuration(async (tx) => {
      const candidate = await tx.ingestionCandidate.findUnique({ where: { id: candidateId } });
      if (!candidate) {
        throw new NotFoundException({ code: 'CANDIDATE_NOT_FOUND', message: 'Ingestion candidate not found' });
      }
      if (candidate.status !== 'PENDING_REVIEW') {
        throw new BadRequestException({
          code: 'CANDIDATE_ALREADY_REVIEWED',
          message: `Candidate is already ${candidate.status}`,
        });
      }

      if (input.decision === 'REJECT') {
        const rejected = await tx.ingestionCandidate.update({
          where: { id: candidateId },
          data: {
            status: 'REJECTED',
            reviewNotes: input.reviewNotes ?? null,
            reviewedByUserId: actorUserId,
            reviewedAt: new Date(),
          },
        });
        await this.audit.record(
          {
            actorDomain: 'PLATFORM',
            actorUserId,
            action: 'CATALOG_CANDIDATE_REJECTED',
            resourceType: 'ingestion_candidate',
            resourceId: candidateId,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { reviewNotes: input.reviewNotes },
          },
          tx,
        );
        return { candidate: rejected, promotedPackId: null };
      }

      const payload = candidate.payloadJson as unknown as SubmitCatalogCandidateInput;
      const { canonicalString, signatureHash } = await computeCompositionSignature({
        ingredients: payload.ingredients.map((i) => ({
          innName: i.innName,
          saltName: i.saltName ?? null,
          strengthValue: i.strengthValue,
          strengthUnit: i.strengthUnit,
        })),
        dosageForm: payload.dosageForm,
        route: payload.route,
        releaseCharacteristic: payload.releaseCharacteristic,
      });

      // 1. Upsert GenericFormulation + Ingredients + SaltForms
      let formulation = await tx.genericFormulation.findUnique({
        where: { compositionSignatureHash: signatureHash },
      });

      if (!formulation) {
        const summaryParts = payload.ingredients.map((i) => {
          const std = standardizeStrength(i.strengthValue, i.strengthUnit);
          return `${i.saltName ? `${i.innName} (${i.saltName})` : i.innName} ${std.value}${std.unit}`;
        });
        formulation = await tx.genericFormulation.create({
          data: {
            id: generateUuidV7(),
            dosageForm: payload.dosageForm,
            route: payload.route,
            releaseCharacteristic: payload.releaseCharacteristic,
            compositionSummary: summaryParts.join(' + '),
            canonicalString,
            compositionSignatureHash: signatureHash,
          },
        });

        for (const ing of payload.ingredients) {
          const normInn = normalizeInnName(ing.innName);
          let activeIng = await tx.activeIngredient.findUnique({ where: { normalizedName: normInn } });
          if (!activeIng) {
            activeIng = await tx.activeIngredient.create({
              data: {
                id: generateUuidV7(),
                innName: ing.innName.trim(),
                normalizedName: normInn,
                atcCode: ing.atcCode ?? null,
                therapeuticClass: ing.therapeuticClass ?? null,
                isNlemEssential: ing.isNlemEssential ?? false,
              },
            });
          } else if (
            (!activeIng.therapeuticClass && ing.therapeuticClass) ||
            (!activeIng.atcCode && ing.atcCode)
          ) {
            activeIng = await tx.activeIngredient.update({
              where: { id: activeIng.id },
              data: {
                ...(ing.therapeuticClass && !activeIng.therapeuticClass
                  ? { therapeuticClass: ing.therapeuticClass }
                  : {}),
                ...(ing.atcCode && !activeIng.atcCode ? { atcCode: ing.atcCode } : {}),
              },
            });
          }

          let saltFormId: string | null = null;
          if (ing.saltName?.trim()) {
            const normSalt = ing.saltName.trim().toLowerCase().replace(/\s+/g, ' ');
            let salt = await tx.saltForm.findUnique({
              where: { ingredientId_normalizedSaltName: { ingredientId: activeIng.id, normalizedSaltName: normSalt } },
            });
            if (!salt) {
              salt = await tx.saltForm.create({
                data: {
                  id: generateUuidV7(),
                  ingredientId: activeIng.id,
                  saltName: ing.saltName.trim(),
                  normalizedSaltName: normSalt,
                },
              });
            }
            saltFormId = salt.id;
          }

          const std = standardizeStrength(ing.strengthValue, ing.strengthUnit);
          await tx.formulationIngredient.create({
            data: {
              id: generateUuidV7(),
              formulationId: formulation.id,
              ingredientId: activeIng.id,
              saltFormId,
              strengthValue: std.value,
              strengthUnit: std.unit,
            },
          });
        }
      }

      // 2. Upsert Manufacturer & optional Marketer
      const normMfg = payload.manufacturerName.trim().toLowerCase().replace(/\s+/g, ' ');
      let mfg = await tx.manufacturer.findUnique({ where: { normalizedName: normMfg } });
      if (!mfg) {
        mfg = await tx.manufacturer.create({
          data: { id: generateUuidV7(), legalName: payload.manufacturerName.trim(), normalizedName: normMfg },
        });
      }

      let marketerId: string | null = null;
      if (payload.marketerName?.trim()) {
        const normMkt = payload.marketerName.trim().toLowerCase().replace(/\s+/g, ' ');
        let mkt = await tx.manufacturer.findUnique({ where: { normalizedName: normMkt } });
        if (!mkt) {
          mkt = await tx.manufacturer.create({
            data: { id: generateUuidV7(), legalName: payload.marketerName.trim(), normalizedName: normMkt },
          });
        }
        marketerId = mkt.id;
      }

      // 3. Upsert MedicineProduct
      const normBrand = payload.brandName.trim().toLowerCase().replace(/\s+/g, ' ');
      let product = await tx.medicineProduct.findUnique({
        where: {
          normalizedBrandName_formulationId_manufacturerId: {
            normalizedBrandName: normBrand,
            formulationId: formulation.id,
            manufacturerId: mfg.id,
          },
        },
      });
      if (!product) {
        product = await tx.medicineProduct.create({
          data: {
            id: generateUuidV7(),
            brandName: payload.brandName.trim(),
            normalizedBrandName: normBrand,
            formulationId: formulation.id,
            manufacturerId: mfg.id,
            marketerId,
            scheduleClass: payload.scheduleClass,
            isBanned: payload.isBanned ?? false,
            banNotificationRef: payload.banNotificationRef ?? null,
            verificationStatus: 'VERIFIED',
            lastVerifiedAt: new Date(),
          },
        });
      }

      // 4. Upsert MedicinePack
      let pack = await tx.medicinePack.findUnique({
        where: { productId_packLabel: { productId: product.id, packLabel: payload.packLabel.trim() } },
      });
      if (!pack) {
        pack = await tx.medicinePack.create({
          data: {
            id: generateUuidV7(),
            productId: product.id,
            packLabel: payload.packLabel.trim(),
            unitsPerPack: payload.unitsPerPack,
            gtinBarcode: payload.gtinBarcode ?? null,
            hsnCode: payload.hsnCode,
            defaultGstRate: payload.defaultGstRate,
            mrpReference: payload.mrpReference ?? null,
            nppaCeilingPrice: payload.nppaCeilingPrice ?? null,
            isNlemScheduled: payload.isNlemScheduled ?? false,
          },
        });
      }

      // 5. Record Provenance
      await tx.sourceProvenance.create({
        data: {
          id: generateUuidV7(),
          entityType: 'medicine_pack',
          entityId: pack.id,
          sourceName: candidate.sourceName,
          sourceRecordId: candidate.sourceRecordId,
          sourceUrl: payload.sourceUrl ?? null,
          rawPayloadJson: candidate.payloadJson as object,
          approvedByPlatformUserId: actorUserId,
        },
      });

      const approved = await tx.ingestionCandidate.update({
        where: { id: candidateId },
        data: {
          status: 'APPROVED',
          reviewNotes: input.reviewNotes ?? null,
          reviewedByUserId: actorUserId,
          reviewedAt: new Date(),
        },
      });

      await this.audit.record(
        {
          actorDomain: 'PLATFORM',
          actorUserId,
          action: 'CATALOG_CANDIDATE_APPROVED',
          resourceType: 'medicine_pack',
          resourceId: pack.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { candidateId, brandName: product.brandName, compositionSignatureHash: signatureHash },
        },
        tx,
      );

      return { candidate: approved, promotedPackId: pack.id, productId: product.id };
    });
  }

  async listVerifiedPacks(search?: string) {
    const packs = await this.prisma.client.medicinePack.findMany({
      where: search
        ? {
            OR: [
              { gtinBarcode: { equals: search } },
              { product: { brandName: { contains: search, mode: 'insensitive' } } },
              { product: { formulation: { compositionSummary: { contains: search, mode: 'insensitive' } } } },
            ],
          }
        : undefined,
      include: {
        product: {
          include: {
            formulation: true,
            manufacturer: true,
            marketer: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return packs.map((p) => ({
      id: p.id,
      productId: p.product.id,
      brandName: p.product.brandName,
      compositionSummary: p.product.formulation.compositionSummary,
      dosageForm: p.product.formulation.dosageForm,
      releaseCharacteristic: p.product.formulation.releaseCharacteristic,
      manufacturerName: p.product.manufacturer.legalName,
      packLabel: p.packLabel,
      unitsPerPack: p.unitsPerPack,
      gtinBarcode: p.gtinBarcode,
      mrpReference: p.mrpReference ? Number(p.mrpReference) : null,
      nppaCeilingPrice: p.nppaCeilingPrice ? Number(p.nppaCeilingPrice) : null,
      isNlemScheduled: p.isNlemScheduled,
      scheduleClass: p.product.scheduleClass,
      isBanned: p.product.isBanned,
      banNotificationRef: p.product.banNotificationRef,
      verificationStatus: p.product.verificationStatus,
    }));
  }

  async updateProductRegulatoryStatus(
    productId: string,
    input: { isBanned: boolean; banNotificationRef?: string; scheduleClass?: MedicineScheduleClass },
    actorUserId: string,
    meta: RequestMeta,
  ) {
    return this.prisma.withCatalogCuration(async (tx) => {
      const existing = await tx.medicineProduct.findUnique({ where: { id: productId } });
      if (!existing) {
        throw new NotFoundException({ code: 'CATALOG_PRODUCT_NOT_FOUND', message: 'Product not found' });
      }
      const updated = await tx.medicineProduct.update({
        where: { id: productId },
        data: {
          isBanned: input.isBanned,
          banNotificationRef: input.banNotificationRef ?? null,
          ...(input.scheduleClass ? { scheduleClass: input.scheduleClass } : {}),
        },
      });
      await this.audit.record(
        {
          actorDomain: 'PLATFORM',
          actorUserId,
          action: 'CATALOG_REGULATORY_STATUS_UPDATED',
          resourceType: 'medicine_product',
          resourceId: productId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: input,
        },
        tx,
      );
      return updated;
    });
  }
}
