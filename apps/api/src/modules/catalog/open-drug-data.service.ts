import { BadGatewayException, ConflictException, Injectable } from '@nestjs/common';
import type { SubmitCatalogCandidateInput } from '@medrishi/validation';
import { CatalogService } from './catalog.service.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';

export type PublicDrugApiProvider = 'OPENFDA' | 'RXNORM' | 'DAILYMED' | 'PUBCHEM';

export interface BulkImportRecordInput {
  sourceRecordId: string;
  brandName: string;
  manufacturerName: string;
  innName: string;
  saltName?: string;
  strengthValue: number;
  strengthUnit: string;
  dosageForm: string;
  route: string;
  releaseCharacteristic: 'IR' | 'SR' | 'XR' | 'ER' | 'DR' | 'MD' | 'CR';
  scheduleClass: 'OTC' | 'H' | 'H1' | 'X' | 'G' | 'NDPS' | 'C_C1';
  packLabel: string;
  unitsPerPack: number;
  mrpReference?: number;
  nppaCeilingPrice?: number;
  isNlemScheduled: boolean;
  therapeuticClass?: string;
}

export interface IngestionBatchResult {
  provider: string;
  query?: string;
  fetchedCount: number;
  queuedCount: number;
  duplicateSkippedCount: number;
  errorCount: number;
  queuedCandidates: Array<{ id: string; sourceRecordId: string; brandName: string }>;
  errors: Array<{ sourceRecordId: string; message: string }>;
  notice: string;
}

function parseStrength(raw?: string): { value: number; unit: string } {
  if (!raw) return { value: 1, unit: 'unit' };
  const m = raw.match(/(\d+(?:\.\d+)?)\s*(mcg|mg|g|ml|iu|%|unit)/i);
  if (!m) return { value: 1, unit: 'unit' };
  const num = Number(m[1]);
  const rawUnit = m[2] ?? 'unit';
  const unit = rawUnit.toLowerCase() === 'iu' ? 'IU' : rawUnit.toLowerCase();
  if (!Number.isFinite(num) || num <= 0) return { value: 1, unit: 'unit' };
  return { value: num, unit };
}

function mapRelease(dosageForm: string): 'IR' | 'SR' | 'XR' | 'ER' | 'DR' | 'MD' | 'CR' {
  const lower = dosageForm.toLowerCase();
  if (lower.includes('extended') || lower.includes('er ') || lower.endsWith(' er')) return 'ER';
  if (lower.includes('sustained') || lower.includes('sr ')) return 'SR';
  if (lower.includes('delayed') || lower.includes('enteric')) return 'DR';
  if (lower.includes('controlled')) return 'CR';
  if (lower.includes('dispersible')) return 'MD';
  return 'IR';
}

function mapScheduleFromFdaMarketing(cat?: string): 'OTC' | 'H' | 'H1' | 'X' | 'G' | 'NDPS' | 'C_C1' {
  if (!cat) return 'OTC';
  const upper = cat.toUpperCase();
  if (upper.includes('OTC')) return 'OTC';
  if (upper.includes('NDA') || upper.includes('ANDA') || upper.includes('BLA')) return 'H';
  return 'H';
}

@Injectable()
export class OpenDrugDataService {
  constructor(private readonly catalogService: CatalogService) {}

  private async safeFetchJson<T>(url: string, provider: string): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MedRishi-Catalog-Curator/1.0 (+https://github.com/Rushikesh5102/MedRishi)',
        },
        signal: AbortSignal.timeout(10000),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new BadGatewayException({
        code: 'PUBLIC_API_UNREACHABLE',
        message: `Failed to reach ${provider}: ${msg}`,
      });
    }

    if (res.status === 404) {
      return {} as T;
    }

    if (!res.ok) {
      throw new BadGatewayException({
        code: 'PUBLIC_API_ERROR',
        message: `${provider} returned HTTP ${res.status}`,
      });
    }
    return (await res.json()) as T;
  }

  private async queueCandidates(
    provider: string,
    candidates: SubmitCatalogCandidateInput[],
    actorUserId: string,
    meta: RequestMeta,
    query?: string,
  ): Promise<IngestionBatchResult> {
    let queuedCount = 0;
    let duplicateSkippedCount = 0;
    const queuedCandidates: Array<{ id: string; sourceRecordId: string; brandName: string }> = [];
    const errors: Array<{ sourceRecordId: string; message: string }> = [];

    for (const candidate of candidates) {
      try {
        const saved = await this.catalogService.submitCandidate(candidate, actorUserId, meta);
        queuedCount += 1;
        queuedCandidates.push({
          id: saved.id,
          sourceRecordId: saved.sourceRecordId,
          brandName: saved.brandName,
        });
      } catch (err: unknown) {
        if (err instanceof ConflictException) {
          duplicateSkippedCount += 1;
        } else {
          errors.push({
            sourceRecordId: candidate.sourceRecordId,
            message: err instanceof Error ? err.message : 'Failed to queue candidate',
          });
        }
      }
    }

    return {
      provider,
      ...(query ? { query } : {}),
      fetchedCount: candidates.length,
      queuedCount,
      duplicateSkippedCount,
      errorCount: errors.length,
      queuedCandidates,
      errors,
      notice:
        'All fetched records are staged as PENDING_REVIEW with full source provenance. Human curator approval is required before appearing in pharmacy or public catalogs.',
    };
  }

  async fetchFromPublicApi(
    provider: PublicDrugApiProvider,
    query: string,
    limit: number,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<IngestionBatchResult> {
    const cleanQuery = query.trim();
    let candidates: SubmitCatalogCandidateInput[] = [];

    if (provider === 'OPENFDA') {
      candidates = await this.fetchOpenFda(cleanQuery, limit);
    } else if (provider === 'RXNORM') {
      candidates = await this.fetchRxNorm(cleanQuery, limit);
    } else if (provider === 'DAILYMED') {
      candidates = await this.fetchDailyMed(cleanQuery, limit);
    } else if (provider === 'PUBCHEM') {
      candidates = await this.fetchPubChem(cleanQuery, limit);
    }

    return this.queueCandidates(provider, candidates, actorUserId, meta, cleanQuery);
  }

  private async fetchOpenFda(query: string, limit: number): Promise<SubmitCatalogCandidateInput[]> {
    const escaped = encodeURIComponent(`brand_name:"${query}"+generic_name:"${query}"`);
    const url = `https://api.fda.gov/drug/ndc.json?search=${escaped}&limit=${limit}`;
    interface OpenFdaNdcResponse {
      results?: Array<{
        product_ndc?: string;
        brand_name?: string;
        generic_name?: string;
        labeler_name?: string;
        dosage_form?: string;
        route?: string[];
        marketing_category?: string;
        pharm_class?: string[];
        active_ingredients?: Array<{ name?: string; strength?: string }>;
        packaging?: Array<{ description?: string }>;
      }>;
    }

    const data = await this.safeFetchJson<OpenFdaNdcResponse>(url, 'OpenFDA NDC API');
    const results = data.results ?? [];

    return results
      .filter((r) => Boolean(r.product_ndc && (r.brand_name || r.generic_name)))
      .map((r) => {
        const dosageForm = (r.dosage_form || 'Tablet').slice(0, 60);
        const route = (r.route?.[0] || 'Oral').slice(0, 60);
        const ingredients =
          (r.active_ingredients ?? [])
            .filter((i) => Boolean(i.name))
            .slice(0, 12)
            .map((i) => {
              const s = parseStrength(i.strength);
              return {
                innName: (i.name || r.generic_name || 'Unknown').slice(0, 160),
                strengthValue: s.value,
                strengthUnit: s.unit,
                therapeuticClass: r.pharm_class?.[0]?.replace(/\s*\[.*\]\s*$/, '').slice(0, 120),
                isNlemEssential: false,
              };
            });

        if (ingredients.length === 0) {
          ingredients.push({
            innName: (r.generic_name || r.brand_name || 'Unknown').slice(0, 160),
            strengthValue: 1,
            strengthUnit: 'unit',
            therapeuticClass: undefined,
            isNlemEssential: false,
          });
        }

        return {
          sourceName: 'OPENFDA',
          sourceRecordId: `NDC-${r.product_ndc}`.slice(0, 120),
          sourceUrl: `https://api.fda.gov/drug/ndc.json?search=product_ndc:"${encodeURIComponent(r.product_ndc!)}"`,
          brandName: (r.brand_name || r.generic_name || 'Unnamed Product').slice(0, 160),
          manufacturerName: (r.labeler_name || 'Unknown Labeler').slice(0, 180),
          dosageForm,
          route,
          releaseCharacteristic: mapRelease(dosageForm),
          scheduleClass: mapScheduleFromFdaMarketing(r.marketing_category),
          isBanned: false,
          packLabel: (r.packaging?.[0]?.description || 'Standard Pack').slice(0, 80),
          unitsPerPack: 10,
          hsnCode: '3004',
          defaultGstRate: 12,
          isNlemScheduled: false,
          ingredients,
        };
      });
  }

  private async fetchRxNorm(query: string, limit: number): Promise<SubmitCatalogCandidateInput[]> {
    const url = `https://rxnav.nlm.nih.gov/REST/drugs.json?name=${encodeURIComponent(query)}`;
    interface RxNormResponse {
      drugGroup?: {
        conceptGroup?: Array<{
          tty?: string;
          conceptProperties?: Array<{
            rxcui?: string;
            name?: string;
            synonym?: string;
          }>;
        }>;
      };
    }

    const data = await this.safeFetchJson<RxNormResponse>(url, 'NIH RxNorm API');
    const groups = data.drugGroup?.conceptGroup ?? [];
    const concepts = groups.flatMap((g) => g.conceptProperties ?? []).filter((c) => Boolean(c.rxcui && c.name));

    return concepts.slice(0, limit).map((c) => {
      const displayName = (c.synonym || c.name || query).slice(0, 160);
      const parsed = parseStrength(c.name);
      const formMatch = (c.name || '').match(/(tablet|capsule|syrup|injection|suspension|solution|cream|ointment|drops)/i);
      const rawForm = formMatch?.[1];
      const dosageForm = rawForm ? rawForm.charAt(0).toUpperCase() + rawForm.slice(1).toLowerCase() : 'Tablet';

      return {
        sourceName: 'RXNORM',
        sourceRecordId: `RXCUI-${c.rxcui}`.slice(0, 120),
        sourceUrl: `https://rxnav.nlm.nih.gov/REST/rxcui/${encodeURIComponent(c.rxcui!)}/properties.json`,
        brandName: displayName,
        manufacturerName: 'NIH RxNorm Reference (Verify Indian Mfr)',
        dosageForm,
        route: dosageForm === 'Injection' ? 'Parenteral' : dosageForm === 'Cream' || dosageForm === 'Ointment' ? 'Topical' : 'Oral',
        releaseCharacteristic: mapRelease(c.name || ''),
        scheduleClass: 'H',
        isBanned: false,
        packLabel: 'Standard Pack',
        unitsPerPack: 10,
        hsnCode: '3004',
        defaultGstRate: 12,
        isNlemScheduled: false,
        ingredients: [
          {
            innName: query.slice(0, 160),
            strengthValue: parsed.value,
            strengthUnit: parsed.unit,
            isNlemEssential: false,
          },
        ],
      };
    });
  }

  private async fetchDailyMed(query: string, limit: number): Promise<SubmitCatalogCandidateInput[]> {
    const url = `https://dailymed.nlm.nih.gov/dailymed/services/v2/spls.json?drug_name=${encodeURIComponent(query)}&pagesize=${limit}`;
    interface DailyMedResponse {
      data?: Array<{
        setid?: string;
        title?: string;
        published_date?: string;
      }>;
    }

    const data = await this.safeFetchJson<DailyMedResponse>(url, 'NIH DailyMed SPL API');
    const rows = (data.data ?? []).filter((d) => Boolean(d.setid && d.title));

    return rows.slice(0, limit).map((d) => {
      const title = d.title!.replace(/\s+/g, ' ').trim();
      const bracketMatch = title.match(/\[([^\]]+)\]/);
      const manufacturer = bracketMatch?.[1] ? bracketMatch[1].trim().slice(0, 180) : 'DailyMed Labeler';
      const brand = title.replace(/\[[^\]]+\]/g, '').trim().slice(0, 160) || query;
      const formMatch = title.match(/(tablet|capsule|syrup|injection|suspension|solution|cream|ointment)/i);
      const rawForm = formMatch?.[1];
      const dosageForm = rawForm ? rawForm.charAt(0).toUpperCase() + rawForm.slice(1).toLowerCase() : 'Tablet';

      return {
        sourceName: 'DAILYMED',
        sourceRecordId: `SPL-${d.setid}`.slice(0, 120),
        sourceUrl: `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${encodeURIComponent(d.setid!)}`,
        brandName: brand,
        manufacturerName: manufacturer,
        dosageForm,
        route: 'Oral',
        releaseCharacteristic: mapRelease(title),
        scheduleClass: 'H',
        isBanned: false,
        packLabel: 'Standard Pack',
        unitsPerPack: 10,
        hsnCode: '3004',
        defaultGstRate: 12,
        isNlemScheduled: false,
        ingredients: [
          {
            innName: query.slice(0, 160),
            strengthValue: 1,
            strengthUnit: 'unit',
            isNlemEssential: false,
          },
        ],
      };
    });
  }

  private async fetchPubChem(query: string, limit: number): Promise<SubmitCatalogCandidateInput[]> {
    const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/property/MolecularFormula,MolecularWeight,IUPACName/JSON`;
    interface PubChemResponse {
      PropertyTable?: {
        Properties?: Array<{
          CID?: number;
          MolecularFormula?: string;
          MolecularWeight?: string | number;
          IUPACName?: string;
        }>;
      };
    }

    const data = await this.safeFetchJson<PubChemResponse>(url, 'NCBI PubChem API');
    const props = (data.PropertyTable?.Properties ?? []).filter((p) => Boolean(p.CID));

    return props.slice(0, limit).map((p) => ({
      sourceName: 'PUBCHEM',
      sourceRecordId: `CID-${p.CID}`,
      sourceUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
      brandName: `${query} (PubChem Reference)`.slice(0, 160),
      manufacturerName: 'NCBI PubChem Chemical Reference',
      dosageForm: 'API / Compound',
      route: 'Oral',
      releaseCharacteristic: 'IR',
      scheduleClass: 'OTC',
      isBanned: false,
      packLabel: p.MolecularFormula ? `Formula: ${p.MolecularFormula}`.slice(0, 80) : 'Reference Entry',
      unitsPerPack: 1,
      hsnCode: '3004',
      defaultGstRate: 12,
      isNlemScheduled: false,
      ingredients: [
        {
          innName: query.slice(0, 160),
          saltName: p.IUPACName ? p.IUPACName.slice(0, 160) : undefined,
          strengthValue: Number(p.MolecularWeight) > 0 ? Number(p.MolecularWeight) : 1,
          strengthUnit: 'g/mol',
          isNlemEssential: false,
        },
      ],
    }));
  }

  async bulkImport(
    sourceName: 'CDSCO' | 'NPPA' | 'NLEM' | 'JAN_AUSHADHI' | 'OPENSOURCE_DATASET' | 'MANUAL_CURATION',
    records: BulkImportRecordInput[],
    sourceUrl: string | undefined,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<IngestionBatchResult> {
    const candidates: SubmitCatalogCandidateInput[] = records.map((r) => ({
      sourceName,
      sourceRecordId: r.sourceRecordId,
      ...(sourceUrl ? { sourceUrl } : {}),
      brandName: r.brandName,
      manufacturerName: r.manufacturerName,
      dosageForm: r.dosageForm,
      route: r.route,
      releaseCharacteristic: r.releaseCharacteristic,
      scheduleClass: r.scheduleClass,
      isBanned: false,
      packLabel: r.packLabel,
      unitsPerPack: r.unitsPerPack,
      hsnCode: '3004',
      defaultGstRate: 12,
      mrpReference: r.mrpReference,
      nppaCeilingPrice: r.nppaCeilingPrice,
      isNlemScheduled: r.isNlemScheduled,
      ingredients: [
        {
          innName: r.innName,
          saltName: r.saltName,
          strengthValue: r.strengthValue,
          strengthUnit: r.strengthUnit,
          therapeuticClass: r.therapeuticClass,
          isNlemEssential: r.isNlemScheduled,
        },
      ],
    }));

    return this.queueCandidates(sourceName, candidates, actorUserId, meta);
  }
}
