import { Injectable, NotFoundException } from '@nestjs/common';
import type { MedicalConditionReferenceDto } from '@medrishi/types';
import { generateUuidV7 } from '@medrishi/shared';
import type { UpsertMedicalConditionInput, UpsertMonographInput } from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';

export const NON_PRESCRIPTIVE_NOTICE =
  'Educational reference only. Does not constitute medical advice, diagnosis, or prescription. Consult a registered medical practitioner.';

@Injectable()
export class DiseaseReferenceService {
  constructor(private readonly prisma: PrismaService) {}

  async searchConditions(query?: string, category?: string): Promise<MedicalConditionReferenceDto[]> {
    const q = query?.trim();
    const rows = await this.prisma.client.medicalConditionReference.findMany({
      where: {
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

    return rows.map((r) => this.toDto(r));
  }

  async getConditionBySlug(slug: string): Promise<MedicalConditionReferenceDto> {
    const row = await this.prisma.client.medicalConditionReference.findUnique({
      where: { slug },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'CONDITION_NOT_FOUND',
        message: 'Medical condition reference not found',
      });
    }
    return this.toDto(row);
  }

  async searchMonographs(query: string) {
    const stopWords = new Set(['explain', 'show', 'what', 'about', 'for', 'the', 'and', 'with', 'rules', 'compliance']);
    const tokens = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !stopWords.has(t));

    if (tokens.length === 0) {
      return this.prisma.client.catalogMonograph.findMany({
        orderBy: { publishedAt: 'desc' },
        take: 10,
      });
    }

    return this.prisma.client.catalogMonograph.findMany({
      where: {
        OR: tokens.flatMap((t) => [
          { title: { contains: t, mode: 'insensitive' } },
          { content: { contains: t, mode: 'insensitive' } },
          { sourceName: { contains: t, mode: 'insensitive' } },
        ]),
      },
      orderBy: { publishedAt: 'desc' },
      take: 10,
    });
  }

  async upsertCondition(dto: UpsertMedicalConditionInput) {
    return this.prisma.withCatalogCuration(async (tx) => {
      const row = await tx.medicalConditionReference.upsert({
        where: { slug: dto.slug },
        update: {
          name: dto.name,
          icd10Code: dto.icd10Code ?? null,
          category: dto.category,
          summary: dto.summary,
          typesJson: dto.types,
          medicineCategoriesJson: dto.medicineCategories,
          guidelinesSummary: dto.guidelinesSummary,
          safetyWarningsJson: dto.safetyWarnings,
          clinicalResourcesJson: dto.clinicalResources,
          sourceReference: dto.sourceReference,
          isVerified: true,
        },
        create: {
          id: generateUuidV7(),
          slug: dto.slug,
          name: dto.name,
          icd10Code: dto.icd10Code ?? null,
          category: dto.category,
          summary: dto.summary,
          typesJson: dto.types,
          medicineCategoriesJson: dto.medicineCategories,
          guidelinesSummary: dto.guidelinesSummary,
          safetyWarningsJson: dto.safetyWarnings,
          clinicalResourcesJson: dto.clinicalResources,
          sourceReference: dto.sourceReference,
          isVerified: true,
        },
      });
      return this.toDto(row);
    });
  }

  async upsertMonograph(dto: UpsertMonographInput) {
    return this.prisma.withCatalogCuration(async (tx) => {
      return tx.catalogMonograph.upsert({
        where: { entityType_title: { entityType: dto.entityType, title: dto.title } },
        update: {
          content: dto.content,
          sourceName: dto.sourceName,
          sourceUrl: dto.sourceUrl ?? null,
        },
        create: {
          id: generateUuidV7(),
          entityType: dto.entityType,
          title: dto.title,
          content: dto.content,
          sourceName: dto.sourceName,
          sourceUrl: dto.sourceUrl ?? null,
        },
      });
    });
  }

  private toDto(r: {
    id: string;
    slug: string;
    name: string;
    icd10Code: string | null;
    category: string;
    summary: string;
    typesJson: unknown;
    medicineCategoriesJson: unknown;
    guidelinesSummary: string;
    safetyWarningsJson: unknown;
    clinicalResourcesJson: unknown;
    isVerified: boolean;
    sourceReference: string;
  }): MedicalConditionReferenceDto {
    return {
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
      nonPrescriptiveNotice: NON_PRESCRIPTIVE_NOTICE,
    };
  }
}
