import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateUuidV7, normalizeInnName } from '@medrishi/shared';
import type {
  CatalogVerificationStatus,
  IntelligenceCatalogItem,
  IntelligenceInInventoryItem,
  MedicineIntelligenceSearchResponse,
  MedicineScheduleClass,
  ReleaseCharacteristic,
  TenantSessionProfile,
} from '@medrishi/types';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';

@Injectable()
export class MedicineIntelligenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async searchIntelligence(
    profile: TenantSessionProfile,
    branchId: string,
    rawQuery: string,
  ): Promise<MedicineIntelligenceSearchResponse> {
    const q = rawQuery.trim();
    if (!q) {
      throw new BadRequestException({ code: 'QUERY_REQUIRED', message: 'Search query q is required' });
    }
    const normalizedInn = normalizeInnName(q);
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    // 1. Query Global Catalog for matching packs (by brand, GTIN, composition summary, or normalized INN)
    const matchedPacks = await this.prisma.client.medicinePack.findMany({
      where: {
        product: { verificationStatus: 'VERIFIED' },
        OR: [
          { gtinBarcode: { equals: q } },
          { product: { brandName: { contains: q, mode: 'insensitive' } } },
          { product: { formulation: { compositionSummary: { contains: q, mode: 'insensitive' } } } },
          {
            product: {
              formulation: {
                ingredients: {
                  some: {
                    ingredient: {
                      OR: [
                        { normalizedName: { contains: normalizedInn } },
                        { innName: { contains: q, mode: 'insensitive' } },
                      ],
                    },
                  },
                },
              },
            },
          },
        ],
      },
      include: {
        product: {
          include: {
            manufacturer: true,
            marketer: true,
            formulation: {
              include: {
                ingredients: {
                  include: { ingredient: true, saltForm: true },
                },
              },
            },
          },
        },
      },
      take: 40,
    });

    const targetSignatureHashes = Array.from(
      new Set(matchedPacks.map((p) => p.product.formulation.compositionSignatureHash)),
    );
    const targetFormulations = matchedPacks.map((p) => p.product.formulation);
    const primaryFormulation = targetFormulations[0] ?? null;

    const targetIngredientIds = Array.from(
      new Set(
        matchedPacks.flatMap((p) =>
          p.product.formulation.ingredients.map((i) => i.ingredientId),
        ),
      ),
    );
    const targetTherapeuticClasses = Array.from(
      new Set(
        matchedPacks
          .flatMap((p) => p.product.formulation.ingredients.map((i) => i.ingredient.therapeuticClass))
          .filter((tc): tc is string => Boolean(tc)),
      ),
    );

    // 2. Fetch all exact-composition packs in Global Catalog
    const exactCatalogPacks =
      targetSignatureHashes.length > 0
        ? await this.prisma.client.medicinePack.findMany({
            where: {
              product: {
                verificationStatus: 'VERIFIED',
                formulation: { compositionSignatureHash: { in: targetSignatureHashes } },
              },
            },
            include: {
              product: {
                include: {
                  manufacturer: true,
                  marketer: true,
                  formulation: true,
                },
              },
            },
            take: 60,
          })
        : [];

    const exactPackIds = exactCatalogPacks.map((p) => p.id);

    // 3. Query Tenant Inventory in Active Branch (Category 1: Available in My Inventory)
    const tenantStockedMeds = await this.prisma.withTenant(profile.organizationId, async (tx) => {
      return tx.tenantMedicine.findMany({
        where: {
          organizationId: profile.organizationId,
          isActive: true,
          OR: [
            ...(exactPackIds.length > 0 ? [{ catalogPackId: { in: exactPackIds } }] : []),
            { brandName: { contains: q, mode: 'insensitive' } },
            { genericComposition: { contains: q, mode: 'insensitive' } },
            { barcode: { equals: q } },
          ],
        },
        include: {
          batches: {
            where: {
              branchId,
              isQuarantined: false,
              currentQtyUnits: { gt: 0 },
              expiryDate: { gte: todayStart },
            },
            orderBy: { expiryDate: 'asc' },
          },
        },
      });
    });

    const inInventory: IntelligenceInInventoryItem[] = [];
    const stockedCatalogPackIds = new Set<string>();

    for (const tm of tenantStockedMeds) {
      const totalAvailableUnits = tm.batches.reduce((s, b) => s + b.currentQtyUnits, 0);
      if (totalAvailableUnits <= 0) continue;

      if (tm.catalogPackId) {
        stockedCatalogPackIds.add(tm.catalogPackId);
      }

      inInventory.push({
        category: 'IN_INVENTORY',
        tenantMedicineId: tm.id,
        catalogPackId: tm.catalogPackId,
        brandName: tm.brandName,
        genericComposition: tm.genericComposition,
        manufacturerName: tm.manufacturerName,
        dosageForm: tm.dosageForm,
        packLabel: tm.packLabel,
        scheduleClass: tm.scheduleClass as MedicineScheduleClass,
        totalAvailableUnits,
        stockStatus: totalAvailableUnits <= tm.minStockLevel ? 'LOW_STOCK' : 'IN_STOCK',
        batches: tm.batches.map((b) => ({
          batchId: b.id,
          batchNumber: b.batchNumber,
          expiryDate: b.expiryDate.toISOString().slice(0, 10),
          availableUnits: b.currentQtyUnits,
          mrp: Number(b.mrp),
        })),
      });
    }

    // 4. Category 2: Exact match in Global DB, NOT in active branch inventory
    const globalNotInInventory: IntelligenceCatalogItem[] = exactCatalogPacks
      .filter((p) => !stockedCatalogPackIds.has(p.id))
      .map((p) => this.serializeCatalogPack(p));

    // 5. Category 3: Related Composition Matches (overlapping active ingredients, different signatureHash)
    const relatedPacksRaw =
      targetIngredientIds.length > 0
        ? await this.prisma.client.medicinePack.findMany({
            where: {
              product: {
                verificationStatus: 'VERIFIED',
                formulation: {
                  compositionSignatureHash: { notIn: targetSignatureHashes },
                  ingredients: { some: { ingredientId: { in: targetIngredientIds } } },
                },
              },
            },
            include: {
              product: {
                include: {
                  manufacturer: true,
                  marketer: true,
                  formulation: {
                    include: { ingredients: { include: { ingredient: true, saltForm: true } } },
                  },
                },
              },
            },
            take: 25,
          })
        : [];

    const relatedCompositionMatches: IntelligenceCatalogItem[] = relatedPacksRaw.map((p) => {
      const reasons = primaryFormulation
        ? this.explainCompositionVariance(primaryFormulation, p.product.formulation)
        : ['Partial composition match'];
      return {
        ...this.serializeCatalogPack(p),
        varianceReasons: reasons,
      };
    });

    // 6. Category 4: Therapeutic Alternatives (same therapeutic class, ZERO overlapping ingredients)
    const therapeuticRaw =
      targetTherapeuticClasses.length > 0
        ? await this.prisma.client.medicinePack.findMany({
            where: {
              product: {
                verificationStatus: 'VERIFIED',
                formulation: {
                  ingredients: {
                    some: { ingredient: { therapeuticClass: { in: targetTherapeuticClasses } } },
                    none: { ingredientId: { in: targetIngredientIds } },
                  },
                },
              },
            },
            include: {
              product: {
                include: {
                  manufacturer: true,
                  marketer: true,
                  formulation: true,
                },
              },
            },
            take: 20,
          })
        : [];

    const therapeuticAlternatives: IntelligenceCatalogItem[] = therapeuticRaw.map((p) => ({
      ...this.serializeCatalogPack(p),
      regulatoryNotice:
        'Therapeutic Class Reference Only — Different Active Molecule. Requires Prescriber Authorization (Pharmacy Practice Regulations, 2015 Reg. 4.3).',
    }));

    return {
      query: q,
      branchId,
      inInventory,
      globalNotInInventory,
      relatedCompositionMatches,
      therapeuticAlternatives,
      substitutionPolicyNotice:
        'Per Indian Pharmacy Practice Regulations, 2015 (Reg. 4.3 & 13(c)), pharmacists shall not substitute a prescribed medicine without explicit consent of the Registered Medical Practitioner.',
    };
  }

  async comparePacks(packIds: string[]) {
    if (packIds.length < 2 || packIds.length > 4) {
      throw new BadRequestException({
        code: 'INVALID_COMPARE_COUNT',
        message: 'Provide between 2 and 4 catalogPackIds to compare',
      });
    }

    const packs = await this.prisma.client.medicinePack.findMany({
      where: { id: { in: packIds } },
      include: {
        product: {
          include: {
            manufacturer: true,
            marketer: true,
            formulation: {
              include: { ingredients: { include: { ingredient: true, saltForm: true } } },
            },
          },
        },
      },
    });

    if (packs.length < 2) {
      throw new NotFoundException({ code: 'PACKS_NOT_FOUND', message: 'At least 2 valid catalog packs required' });
    }

    const baseline = packs[0]!;
    const differences: string[] = [];
    const sigs = new Set(packs.map((p) => p.product.formulation.compositionSignatureHash));
    if (sigs.size === 1) {
      differences.push('All compared products have identical active ingredients, salt forms, strengths, dosage form, route, and release characteristics.');
    } else {
      differences.push('Compared products differ in composition, strength, salt form, or release characteristics.');
      for (let i = 1; i < packs.length; i++) {
        const cur = packs[i]!;
        const reasons = this.explainCompositionVariance(
          baseline.product.formulation,
          cur.product.formulation,
        );
        if (reasons.length > 0) {
          differences.push(`${cur.product.brandName} vs ${baseline.product.brandName}: ${reasons.join('; ')}`);
        }
      }
    }

    return {
      packs: packs.map((p) => ({
        ...this.serializeCatalogPack(p),
        ingredients: p.product.formulation.ingredients.map((i) => ({
          innName: i.ingredient.innName,
          saltName: i.saltForm?.saltName ?? null,
          strength: `${Number(i.strengthValue)} ${i.strengthUnit}`,
          therapeuticClass: i.ingredient.therapeuticClass,
          atcCode: i.ingredient.atcCode,
        })),
      })),
      differences,
    };
  }

  async importPackToTenant(
    profile: TenantSessionProfile,
    packId: string,
    meta: RequestMeta,
  ) {
    const pack = await this.prisma.client.medicinePack.findUnique({
      where: { id: packId },
      include: {
        product: {
          include: {
            manufacturer: true,
            formulation: true,
          },
        },
      },
    });
    if (!pack) {
      throw new NotFoundException({ code: 'CATALOG_PACK_NOT_FOUND', message: 'Catalog pack not found' });
    }

    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const existing = await tx.tenantMedicine.findFirst({
        where: { organizationId: profile.organizationId, catalogPackId: pack.id },
      });
      if (existing) {
        return { ...existing, gstRate: Number(existing.gstRate), alreadyLinked: true };
      }

      const localSku = `GLB-${pack.id.slice(0, 8).toUpperCase()}`;
      const created = await tx.tenantMedicine.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          catalogPackId: pack.id,
          localSku,
          barcode: pack.gtinBarcode ?? null,
          brandName: pack.product.brandName,
          genericComposition: pack.product.formulation.compositionSummary,
          manufacturerName: pack.product.manufacturer.legalName,
          dosageForm: pack.product.formulation.dosageForm,
          packLabel: pack.packLabel,
          unitsPerPack: pack.unitsPerPack,
          hsnCode: pack.hsnCode,
          gstRate: pack.defaultGstRate,
          scheduleClass: pack.product.scheduleClass,
        },
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'TENANT_MEDICINE_IMPORTED_FROM_CATALOG',
          resourceType: 'tenant_medicine',
          resourceId: created.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { catalogPackId: pack.id, brandName: created.brandName },
        },
        tx,
      );

      return { ...created, gstRate: Number(created.gstRate), alreadyLinked: false };
    });
  }

  private explainCompositionVariance(
    base: {
      dosageForm: string;
      route: string;
      releaseCharacteristic: string;
      ingredients: Array<{
        ingredientId: string;
        saltFormId: string | null;
        strengthValue: unknown;
        strengthUnit: string;
        ingredient: { innName: string };
        saltForm: { saltName: string } | null;
      }>;
    },
    candidate: {
      dosageForm: string;
      route: string;
      releaseCharacteristic: string;
      ingredients: Array<{
        ingredientId: string;
        saltFormId: string | null;
        strengthValue: unknown;
        strengthUnit: string;
        ingredient: { innName: string };
        saltForm: { saltName: string } | null;
      }>;
    },
  ): string[] {
    const reasons: string[] = [];
    if (base.dosageForm.toLowerCase() !== candidate.dosageForm.toLowerCase()) {
      reasons.push(`Different dosage form: ${candidate.dosageForm} vs ${base.dosageForm}`);
    }
    if (base.releaseCharacteristic !== candidate.releaseCharacteristic) {
      reasons.push(`Different release: ${candidate.releaseCharacteristic} vs ${base.releaseCharacteristic}`);
    }
    if (base.route.toLowerCase() !== candidate.route.toLowerCase()) {
      reasons.push(`Different route: ${candidate.route} vs ${base.route}`);
    }
    if (base.ingredients.length !== candidate.ingredients.length) {
      reasons.push(`Different ingredient count (${candidate.ingredients.length} vs ${base.ingredients.length})`);
    }
    for (const cIng of candidate.ingredients) {
      const match = base.ingredients.find((b) => b.ingredientId === cIng.ingredientId);
      if (!match) {
        reasons.push(`Contains additional ingredient: ${cIng.ingredient.innName}`);
      } else {
        if (match.saltFormId !== cIng.saltFormId) {
          reasons.push(
            `Different salt form for ${cIng.ingredient.innName}: ${cIng.saltForm?.saltName ?? 'base'} vs ${match.saltForm?.saltName ?? 'base'}`,
          );
        }
        if (
          Number(match.strengthValue) !== Number(cIng.strengthValue) ||
          match.strengthUnit !== cIng.strengthUnit
        ) {
          reasons.push(
            `Different strength for ${cIng.ingredient.innName}: ${Number(cIng.strengthValue)}${cIng.strengthUnit} vs ${Number(match.strengthValue)}${match.strengthUnit}`,
          );
        }
      }
    }
    return reasons;
  }

  private serializeCatalogPack(p: {
    id: string;
    packLabel: string;
    unitsPerPack: number;
    gtinBarcode: string | null;
    mrpReference: unknown;
    nppaCeilingPrice: unknown;
    isNlemScheduled: boolean;
    product: {
      id: string;
      brandName: string;
      scheduleClass: string;
      isBanned: boolean;
      verificationStatus: string;
      manufacturer: { legalName: string };
      marketer: { legalName: string } | null;
      formulation: {
        id: string;
        dosageForm: string;
        route: string;
        releaseCharacteristic: string;
        compositionSummary: string;
      };
    };
  }): IntelligenceCatalogItem {
    return {
      catalogPackId: p.id,
      productId: p.product.id,
      formulationId: p.product.formulation.id,
      brandName: p.product.brandName,
      compositionSummary: p.product.formulation.compositionSummary,
      dosageForm: p.product.formulation.dosageForm,
      route: p.product.formulation.route,
      releaseCharacteristic: p.product.formulation.releaseCharacteristic as ReleaseCharacteristic,
      manufacturerName: p.product.manufacturer.legalName,
      marketerName: p.product.marketer?.legalName ?? null,
      packLabel: p.packLabel,
      unitsPerPack: p.unitsPerPack,
      gtinBarcode: p.gtinBarcode,
      mrpReference: p.mrpReference ? Number(p.mrpReference) : null,
      nppaCeilingPrice: p.nppaCeilingPrice ? Number(p.nppaCeilingPrice) : null,
      isNlemScheduled: p.isNlemScheduled,
      scheduleClass: p.product.scheduleClass as MedicineScheduleClass,
      isBanned: p.product.isBanned,
      verificationStatus: p.product.verificationStatus as CatalogVerificationStatus,
    };
  }
}
