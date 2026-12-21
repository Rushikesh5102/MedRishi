import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module.js';

const PUBLIC_NON_PRESCRIPTIVE_NOTICE =
  'Educational & informational reference only. MedRishi Public Portal does not prescribe medicines, recommend self-medication, or authorize substitution. Always consult a registered medical practitioner.';

@Injectable()
export class PublicPortalService {
  constructor(private readonly prisma: PrismaService) {}

  async searchMedicines(query = '', type: 'all' | 'brand' | 'salt' | 'manufacturer' | 'barcode' = 'all') {
    const q = query.trim();

    const verifiedFilter = { product: { verificationStatus: 'VERIFIED' as const } };
    const packs = await this.prisma.client.medicinePack.findMany({
      where: q
        ? type === 'barcode'
          ? { ...verifiedFilter, gtinBarcode: { equals: q, mode: 'insensitive' } }
          : type === 'brand'
            ? { product: { verificationStatus: 'VERIFIED', brandName: { contains: q, mode: 'insensitive' } } }
            : type === 'manufacturer'
              ? { product: { verificationStatus: 'VERIFIED', manufacturer: { legalName: { contains: q, mode: 'insensitive' } } } }
              : type === 'salt'
                ? { product: { verificationStatus: 'VERIFIED', formulation: { compositionSummary: { contains: q, mode: 'insensitive' } } } }
                : {
                    ...verifiedFilter,
                    OR: [
                      { gtinBarcode: { equals: q, mode: 'insensitive' } },
                      { product: { brandName: { contains: q, mode: 'insensitive' } } },
                      { product: { formulation: { compositionSummary: { contains: q, mode: 'insensitive' } } } },
                      { product: { manufacturer: { legalName: { contains: q, mode: 'insensitive' } } } },
                    ],
                  }
        : verifiedFilter,
      include: {
        product: {
          include: {
            formulation: {
              include: {
                ingredients: {
                  include: { ingredient: true, saltForm: true },
                },
              },
            },
            manufacturer: true,
            marketer: true,
          },
        },
      },
      orderBy: { product: { brandName: 'asc' } },
      take: 40,
    });

    const productIds = Array.from(new Set(packs.map((p) => p.productId)));
    const provs = productIds.length
      ? await this.prisma.client.sourceProvenance.findMany({
          where: { entityType: 'medicine_product', entityId: { in: productIds } },
          select: { entityId: true, sourceName: true, rawPayloadJson: true },
        })
      : [];
    const provMap = new Map<
      string,
      { sourceName: string; category: string | null; usageSummary: string | null; sideEffects: string | null }
    >();
    for (const pr of provs) {
      if (provMap.has(pr.entityId)) continue;
      const raw = (pr.rawPayloadJson ?? {}) as Record<string, unknown>;
      provMap.set(pr.entityId, {
        sourceName: pr.sourceName,
        category: typeof raw.category === 'string' ? raw.category : null,
        usageSummary: typeof raw.usageSummary === 'string' ? raw.usageSummary : null,
        sideEffects: typeof raw.sideEffects === 'string' ? raw.sideEffects : null,
      });
    }

    return {
      query: q,
      searchType: type,
      medicalDisclaimer: PUBLIC_NON_PRESCRIPTIVE_NOTICE,
      items: packs.map((p) => {
        const meta = provMap.get(p.productId);
        return {
          packId: p.id,
          productId: p.productId,
          brandName: p.product.brandName,
          compositionSummary: p.product.formulation.compositionSummary,
          dosageForm: p.product.formulation.dosageForm,
          route: p.product.formulation.route,
          releaseCharacteristic: p.product.formulation.releaseCharacteristic,
          manufacturerName: p.product.manufacturer.legalName,
          marketerName: p.product.marketer?.legalName ?? null,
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
          lastVerifiedAt: p.product.lastVerifiedAt.toISOString(),
          sourceName: meta?.sourceName ?? null,
          category: meta?.category ?? p.product.formulation.ingredients[0]?.ingredient.therapeuticClass ?? null,
          usageSummary: meta?.usageSummary ?? null,
          sideEffects: meta?.sideEffects ?? null,
        };
      }),
    };
  }

  async findSimilarMedicines(packId: string) {
    const selected = await this.prisma.client.medicinePack.findFirst({
      where: { id: packId, product: { verificationStatus: 'VERIFIED' } },
      include: {
        product: {
          include: {
            manufacturer: true,
            formulation: {
              include: {
                ingredients: {
                  include: { ingredient: true },
                },
              },
            },
          },
        },
      },
    });

    if (!selected) {
      throw new NotFoundException({
        code: 'PUBLIC_MEDICINE_NOT_FOUND',
        message: 'Medicine pack not found in the Global Medicine Database.',
      });
    }

    const formulationId = selected.product.formulationId;
    const ingredientIds = selected.product.formulation.ingredients.map((i) => i.ingredientId);

    const [exactPacks, relatedPacks, selectedProv] = await Promise.all([
      this.prisma.client.medicinePack.findMany({
        where: {
          id: { not: selected.id },
          product: {
            verificationStatus: 'VERIFIED',
            formulationId,
          },
        },
        include: {
          product: { include: { manufacturer: true, formulation: true } },
        },
        orderBy: { product: { brandName: 'asc' } },
        take: 40,
      }),
      ingredientIds.length > 0
        ? this.prisma.client.medicinePack.findMany({
            where: {
              id: { not: selected.id },
              product: {
                verificationStatus: 'VERIFIED',
                formulationId: { not: formulationId },
                formulation: {
                  ingredients: { some: { ingredientId: { in: ingredientIds } } },
                },
              },
            },
            include: {
              product: { include: { manufacturer: true, formulation: true } },
            },
            orderBy: { product: { brandName: 'asc' } },
            take: 25,
          })
        : Promise.resolve([]),
      this.prisma.client.sourceProvenance.findFirst({
        where: { entityType: 'medicine_product', entityId: selected.productId },
        select: { sourceName: true, sourceUrl: true, rawPayloadJson: true },
      }),
    ]);

    const raw = (selectedProv?.rawPayloadJson ?? {}) as Record<string, unknown>;

    const mapPack = (p: (typeof exactPacks)[number]) => ({
      packId: p.id,
      productId: p.productId,
      brandName: p.product.brandName,
      compositionSummary: p.product.formulation.compositionSummary,
      dosageForm: p.product.formulation.dosageForm,
      route: p.product.formulation.route,
      releaseCharacteristic: p.product.formulation.releaseCharacteristic,
      manufacturerName: p.product.manufacturer.legalName,
      packLabel: p.packLabel,
      scheduleClass: p.product.scheduleClass,
    });

    return {
      selected: {
        packId: selected.id,
        productId: selected.productId,
        brandName: selected.product.brandName,
        compositionSummary: selected.product.formulation.compositionSummary,
        dosageForm: selected.product.formulation.dosageForm,
        route: selected.product.formulation.route,
        releaseCharacteristic: selected.product.formulation.releaseCharacteristic,
        manufacturerName: selected.product.manufacturer.legalName,
        packLabel: selected.packLabel,
        scheduleClass: selected.product.scheduleClass,
        sourceName: selectedProv?.sourceName ?? null,
        sourceUrl: selectedProv?.sourceUrl ?? null,
        category:
          typeof raw.category === 'string'
            ? raw.category
            : selected.product.formulation.ingredients[0]?.ingredient.therapeuticClass ?? null,
        usageSummary: typeof raw.usageSummary === 'string' ? raw.usageSummary : null,
        sideEffects: typeof raw.sideEffects === 'string' ? raw.sideEffects : null,
      },
      exactSameComposition: exactPacks.map(mapPack),
      relatedSameIngredient: relatedPacks.map(mapPack),
      safetyNotice:
        'Exact composition matches share the listed active salt, strength, dosage form, and release type. Always verify with a registered pharmacist or prescribing doctor before substituting any medicine.',
    };
  }

  async getPackDetail(packId: string) {
    const p = await this.prisma.client.medicinePack.findFirst({
      where: { id: packId, product: { verificationStatus: 'VERIFIED' } },
      include: {
        product: {
          include: {
            formulation: {
              include: {
                ingredients: {
                  include: { ingredient: true, saltForm: true },
                },
              },
            },
            manufacturer: true,
            marketer: true,
          },
        },
      },
    });

    if (!p) {
      throw new NotFoundException({
        code: 'PUBLIC_MEDICINE_NOT_FOUND',
        message: 'Medicine pack not found in the Global Medicine Database.',
      });
    }

    const provenance = await this.prisma.client.sourceProvenance.findMany({
      where: { entityId: { in: [p.productId, p.id] } },
      select: { sourceName: true, sourceRecordId: true, sourceUrl: true, capturedAt: true },
    });

    return {
      packId: p.id,
      productId: p.productId,
      brandName: p.product.brandName,
      compositionSummary: p.product.formulation.compositionSummary,
      dosageForm: p.product.formulation.dosageForm,
      route: p.product.formulation.route,
      releaseCharacteristic: p.product.formulation.releaseCharacteristic,
      ingredients: p.product.formulation.ingredients.map((ing) => ({
        innName: ing.ingredient.innName,
        saltName: ing.saltForm?.saltName ?? null,
        strengthValue: Number(ing.strengthValue),
        strengthUnit: ing.strengthUnit,
        isNlemEssential: ing.ingredient.isNlemEssential,
      })),
      manufacturerName: p.product.manufacturer.legalName,
      marketerName: p.product.marketer?.legalName ?? null,
      packLabel: p.packLabel,
      unitsPerPack: p.unitsPerPack,
      gtinBarcode: p.gtinBarcode,
      hsnCode: p.hsnCode,
      defaultGstRate: Number(p.defaultGstRate),
      mrpReference: p.mrpReference ? Number(p.mrpReference) : null,
      nppaCeilingPrice: p.nppaCeilingPrice ? Number(p.nppaCeilingPrice) : null,
      isNlemScheduled: p.isNlemScheduled,
      scheduleClass: p.product.scheduleClass,
      isBanned: p.product.isBanned,
      banNotificationRef: p.product.banNotificationRef,
      verificationStatus: p.product.verificationStatus,
      lastVerifiedAt: p.product.lastVerifiedAt.toISOString(),
      sources: provenance,
      medicalDisclaimer: PUBLIC_NON_PRESCRIPTIVE_NOTICE,
    };
  }

  async comparePacks(packIds: string[]) {
    if (packIds.length < 2 || packIds.length > 4) {
      throw new BadRequestException({
        code: 'INVALID_COMPARISON_COUNT',
        message: 'Provide between 2 and 4 medicine pack IDs to compare.',
      });
    }

    const packs = await Promise.all(packIds.map((id) => this.getPackDetail(id)));
    return {
      comparedCount: packs.length,
      medicalDisclaimer: PUBLIC_NON_PRESCRIPTIVE_NOTICE,
      packs,
    };
  }

  async listConditions(query?: string, category?: string) {
    const q = query?.trim();
    const rows = await this.prisma.client.medicalConditionReference.findMany({
      where: {
        isVerified: true,
        ...(category ? { category: { equals: category, mode: 'insensitive' } } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { category: { contains: q, mode: 'insensitive' } },
                { summary: { contains: q, mode: 'insensitive' } },
                { icd10Code: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: 30,
    });

    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      icd10Code: r.icd10Code,
      category: r.category,
      summary: r.summary,
      types: Array.isArray(r.typesJson) ? (r.typesJson as string[]) : [],
      medicineCategories: Array.isArray(r.medicineCategoriesJson)
        ? (r.medicineCategoriesJson as string[])
        : [],
      guidelinesSummary: r.guidelinesSummary,
      safetyWarnings: Array.isArray(r.safetyWarningsJson) ? (r.safetyWarningsJson as string[]) : [],
      clinicalResources: Array.isArray(r.clinicalResourcesJson)
        ? (r.clinicalResourcesJson as Array<{ title: string; url: string }>)
        : [],
      isVerified: r.isVerified,
      sourceReference: r.sourceReference,
      nonPrescriptiveNotice: PUBLIC_NON_PRESCRIPTIVE_NOTICE,
    }));
  }

  async getConditionBySlug(slug: string) {
    const all = await this.listConditions();
    const match = all.find((c) => c.slug === slug);
    if (!match) {
      throw new NotFoundException({
        code: 'CONDITION_NOT_FOUND',
        message: 'Educational condition reference not found.',
      });
    }
    return match;
  }

  async getCatalogStats() {
    const [
      products,
      packs,
      formulations,
      ingredients,
      manufacturers,
      nlemPacks,
      bannedProducts,
      conditionsCount,
      schedules,
      dosageForms,
      sources,
      categories,
    ] = await Promise.all([
      this.prisma.client.medicineProduct.count({ where: { verificationStatus: 'VERIFIED' } }),
      this.prisma.client.medicinePack.count({ where: { product: { verificationStatus: 'VERIFIED' } } }),
      this.prisma.client.genericFormulation.count(),
      this.prisma.client.activeIngredient.count(),
      this.prisma.client.manufacturer.count(),
      this.prisma.client.medicinePack.count({
        where: { isNlemScheduled: true, product: { verificationStatus: 'VERIFIED' } },
      }),
      this.prisma.client.medicineProduct.count({ where: { isBanned: true, verificationStatus: 'VERIFIED' } }),
      this.prisma.client.medicalConditionReference.count({ where: { isVerified: true } }),
      this.prisma.client.medicineProduct.groupBy({
        by: ['scheduleClass'],
        where: { verificationStatus: 'VERIFIED' },
        _count: true,
      }),
      this.prisma.client.genericFormulation.groupBy({
        by: ['dosageForm'],
        _count: true,
      }),
      this.prisma.client.sourceProvenance.groupBy({
        by: ['sourceName'],
        _count: true,
      }),
      this.prisma.client.activeIngredient.groupBy({
        by: ['therapeuticClass'],
        where: { therapeuticClass: { not: null } },
        _count: true,
      }),
    ]);

    return {
      products,
      packs,
      formulations,
      ingredients,
      manufacturers,
      categoriesCount: categories.length,
      nlemPacks,
      bannedProducts,
      conditionsCount,
      schedules: schedules.map((s) => ({ scheduleClass: s.scheduleClass, count: s._count })),
      dosageForms: dosageForms.map((d) => ({ dosageForm: d.dosageForm, count: d._count })),
      sources: sources.map((s) => ({ sourceName: s.sourceName, count: s._count })),
      topCategories: categories
        .map((c) => ({ name: c.therapeuticClass ?? 'Uncategorized', count: c._count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 12),
    };
  }

  async getSafetyNotices() {
    const [monographs, bannedProducts] = await Promise.all([
      this.prisma.client.catalogMonograph.findMany({
        orderBy: { publishedAt: 'desc' },
        take: 25,
      }),
      this.prisma.client.medicineProduct.findMany({
        where: { isBanned: true },
        include: { formulation: true, manufacturer: true },
        orderBy: { updatedAt: 'desc' },
        take: 25,
      }),
    ]);

    return {
      notices: monographs.map((m) => ({
        id: m.id,
        entityType: m.entityType,
        title: m.title,
        content: m.content,
        sourceName: m.sourceName,
        sourceUrl: m.sourceUrl,
        publishedAt: m.publishedAt.toISOString(),
      })),
      bannedProducts: bannedProducts.map((p) => ({
        productId: p.id,
        brandName: p.brandName,
        compositionSummary: p.formulation.compositionSummary,
        manufacturerName: p.manufacturer.legalName,
        banNotificationRef: p.banNotificationRef,
      })),
      faqs: [
        {
          question: 'Does MedRishi Public Portal show local pharmacy stock or prices?',
          answer:
            'No. The Public Portal only displays verified Global Medicine Database records and official NPPA/MRP reference prices. Private pharmacy inventory, customer records, and prescriptions are strictly isolated.',
        },
        {
          question: 'Can I purchase or get a prescription for medicines here?',
          answer:
            'No. Under the Drugs Rules, 1945 and Pharmacy Practice Regulations, 2015, Schedule H, H1, and X medicines require a valid prescription from a registered medical practitioner.',
        },
        {
          question: 'How is NPPA Ceiling Price different from MRP?',
          answer:
            'For NLEM-scheduled formulations, the National Pharmaceutical Pricing Authority (NPPA) notifies a ceiling price under DPCO 2013. Retail prices cannot exceed the notified ceiling plus applicable GST or the printed MRP.',
        },
      ],
      medicalDisclaimer: PUBLIC_NON_PRESCRIPTIVE_NOTICE,
    };
  }
}
