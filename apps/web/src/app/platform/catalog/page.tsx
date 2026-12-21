'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, DownloadCloud, FileSpreadsheet, Plus, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface ProviderStatus {
  id: string;
  name: string;
  status: string;
  notes: string;
}

interface CandidateRow {
  id: string;
  sourceName: string;
  sourceRecordId: string;
  brandName: string;
  compositionSignatureHash: string;
  duplicateProductId: string | null;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

interface VerifiedPackRow {
  id: string;
  productId: string;
  brandName: string;
  compositionSummary: string;
  dosageForm: string;
  releaseCharacteristic: string;
  manufacturerName: string;
  packLabel: string;
  scheduleClass: string;
  mrpReference: number | null;
  nppaCeilingPrice: number | null;
  isNlemScheduled: boolean;
  isBanned: boolean;
}

interface CatalogStats {
  products: number;
  packs: number;
  formulations: number;
  ingredients: number;
  manufacturers: number;
  categoriesCount: number;
  nlemPacks: number;
  bannedProducts: number;
  candidatesByStatus: Array<{ status: string; count: number }>;
  sources: Array<{ sourceName: string; count: number }>;
  schedules: Array<{ scheduleClass: string; count: number }>;
  dosageForms: Array<{ dosageForm: string; count: number }>;
  topCategories: Array<{ name: string; count: number }>;
}

export default function PlatformCatalogPage() {
  const { token, user } = usePlatformAuth();
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [stats, setStats] = useState<CatalogStats | null>(null);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [packs, setPacks] = useState<VerifiedPackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSubmit, setShowSubmit] = useState(false);
  const [showBulk, setShowBulk] = useState(false);

  // Live public API pull
  const [apiProvider, setApiProvider] = useState<'OPENFDA' | 'RXNORM' | 'DAILYMED' | 'PUBCHEM'>('OPENFDA');
  const [apiQuery, setApiQuery] = useState('metformin');
  const [apiLimit, setApiLimit] = useState(5);
  const [fetchingApi, setFetchingApi] = useState(false);
  const [apiMsg, setApiMsg] = useState<string | null>(null);

  // Bulk CSV dataset import
  const [bulkSource, setBulkSource] = useState<'JAN_AUSHADHI' | 'NLEM' | 'CDSCO' | 'NPPA' | 'OPENSOURCE_DATASET'>('JAN_AUSHADHI');
  const [bulkSourceUrl, setBulkSourceUrl] = useState('');
  const [bulkCsv, setBulkCsv] = useState(
    'sourceRecordId,brandName,manufacturerName,innName,strengthValue,strengthUnit,dosageForm,scheduleClass,mrpReference\nPMBJP-101,Jan Aushadhi Metformin 500,PMBI,Metformin,500,mg,Tablet,H,12.5',
  );
  const [importingBulk, setImportingBulk] = useState(false);

  const [sourceName, setSourceName] = useState('CDSCO');
  const [sourceRecordId, setSourceRecordId] = useState('');
  const [brandName, setBrandName] = useState('');
  const [manufacturerName, setManufacturerName] = useState('');
  const [innName, setInnName] = useState('');
  const [saltName, setSaltName] = useState('');
  const [strengthValue, setStrengthValue] = useState('');
  const [strengthUnit, setStrengthUnit] = useState('mg');
  const [dosageForm, setDosageForm] = useState('Tablet');
  const [releaseCharacteristic, setReleaseCharacteristic] = useState('IR');
  const [scheduleClass, setScheduleClass] = useState('OTC');
  const [therapeuticClass, setTherapeuticClass] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [provRes, statsRes, candRes, packRes] = await Promise.all([
        apiRequest<{ providers: ProviderStatus[] }>('/platform/catalog/providers', { token }),
        apiRequest<CatalogStats>('/platform/catalog/stats', { token }),
        apiRequest<CandidateRow[]>('/platform/catalog/candidates', { token }),
        apiRequest<VerifiedPackRow[]>('/platform/catalog/packs', { token }),
      ]);
      setProviders(provRes.providers);
      setStats(statsRes);
      setCandidates(candRes);
      setPacks(packRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load global catalog');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const onSubmitCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await apiRequest('/platform/catalog/candidates', {
        method: 'POST',
        token,
        body: {
          sourceName,
          sourceRecordId,
          brandName,
          manufacturerName,
          dosageForm,
          route: 'Oral',
          releaseCharacteristic,
          scheduleClass,
          ingredients: [
            {
              innName,
              ...(saltName.trim() ? { saltName: saltName.trim() } : {}),
              strengthValue: Number(strengthValue),
              strengthUnit,
              ...(therapeuticClass.trim() ? { therapeuticClass: therapeuticClass.trim() } : {}),
            },
          ],
        },
      });
      setShowSubmit(false);
      setSourceRecordId('');
      setBrandName('');
      setInnName('');
      setStrengthValue('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Submission failed');
    }
  };

  const onReview = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    if (!token) return;
    try {
      await apiRequest(`/platform/catalog/candidates/${id}/review`, {
        method: 'POST',
        token,
        body: { decision },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Review failed');
    }
  };

  const toggleBan = async (pack: VerifiedPackRow) => {
    if (!token) return;
    try {
      await apiRequest(`/platform/catalog/products/${pack.productId}/regulatory`, {
        method: 'PATCH',
        token,
        body: {
          isBanned: !pack.isBanned,
          banNotificationRef: !pack.isBanned ? 'CDSCO Regulatory Notice' : undefined,
        },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Regulatory update failed');
    }
  };

  const onFetchPublicApi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setFetchingApi(true);
    setError(null);
    setApiMsg(null);
    try {
      const res = await apiRequest<{
        provider: string;
        fetchedCount: number;
        queuedCount: number;
        duplicateSkippedCount: number;
        errorCount: number;
      }>('/platform/catalog/fetch-public', {
        method: 'POST',
        token,
        body: { provider: apiProvider, query: apiQuery, limit: Number(apiLimit) },
      });
      setApiMsg(
        `${res.provider}: fetched ${res.fetchedCount} record(s) — ${res.queuedCount} queued for review, ${res.duplicateSkippedCount} duplicate(s) skipped, ${res.errorCount} error(s).`,
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Public API fetch failed');
    } finally {
      setFetchingApi(false);
    }
  };

  const onBulkImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setImportingBulk(true);
    setError(null);
    setApiMsg(null);
    try {
      const lines = bulkCsv
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setError('Provide a header row and at least one data row.');
        setImportingBulk(false);
        return;
      }
      const headers = lines[0].split(',').map((h) => h.trim());
      const records = lines.slice(1).slice(0, 200).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        const row: Record<string, string> = {};
        headers.forEach((h, i) => {
          row[h] = cols[i] ?? '';
        });
        return {
          sourceRecordId: row.sourceRecordId || `ROW-${Math.random().toString(36).slice(2, 8)}`,
          brandName: row.brandName || row.innName || 'Unnamed',
          manufacturerName: row.manufacturerName || 'Unverified Manufacturer',
          innName: row.innName || row.brandName || 'Unknown',
          saltName: row.saltName || undefined,
          strengthValue: Number(row.strengthValue) > 0 ? Number(row.strengthValue) : 1,
          strengthUnit: row.strengthUnit || 'unit',
          dosageForm: row.dosageForm || 'Tablet',
          route: row.route || 'Oral',
          releaseCharacteristic: (['IR', 'SR', 'XR', 'ER', 'DR', 'MD', 'CR'].includes(row.releaseCharacteristic)
            ? row.releaseCharacteristic
            : 'IR') as 'IR' | 'SR' | 'XR' | 'ER' | 'DR' | 'MD' | 'CR',
          scheduleClass: (['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1'].includes(row.scheduleClass)
            ? row.scheduleClass
            : 'OTC') as 'OTC' | 'H' | 'H1' | 'X' | 'G' | 'NDPS' | 'C_C1',
          packLabel: row.packLabel || 'Strip of 10',
          unitsPerPack: Number(row.unitsPerPack) > 0 ? Math.floor(Number(row.unitsPerPack)) : 10,
          mrpReference: Number(row.mrpReference) > 0 ? Number(row.mrpReference) : undefined,
          isNlemScheduled: row.isNlemScheduled === 'true' || bulkSource === 'NLEM',
          therapeuticClass: row.therapeuticClass || undefined,
        };
      });

      const res = await apiRequest<{
        provider: string;
        queuedCount: number;
        duplicateSkippedCount: number;
        errorCount: number;
      }>('/platform/catalog/bulk-import', {
        method: 'POST',
        token,
        body: {
          sourceName: bulkSource,
          ...(bulkSourceUrl.trim() ? { sourceUrl: bulkSourceUrl.trim() } : {}),
          records,
        },
      });
      setApiMsg(
        `${res.provider} bulk import: ${res.queuedCount} queued for review, ${res.duplicateSkippedCount} duplicate(s) skipped, ${res.errorCount} error(s).`,
      );
      setShowBulk(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Bulk CSV import failed');
    } finally {
      setImportingBulk(false);
    }
  };

  const canCurate = user?.role === 'SUPER_ADMIN' || user?.role === 'CATALOG_CURATOR';
  const canIngest =
    user?.role === 'SUPER_ADMIN' ||
    user?.role === 'CATALOG_CURATOR' ||
    user?.role === 'PLATFORM_ENGINEER';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Global Medicine Catalog & Ingestion</h1>
          <p className="text-sm text-slate-500">
            Independent canonical medicine master with provenance tracking and mandatory human curator approval.
          </p>
        </div>
        {canIngest ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowBulk((v) => !v)}>
              <FileSpreadsheet className="h-4 w-4" /> Bulk CSV Import
            </Button>
            <Button size="sm" onClick={() => setShowSubmit((v) => !v)}>
              <Plus className="h-4 w-4" /> Submit Source Record
            </Button>
          </div>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {apiMsg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {apiMsg}
        </div>
      ) : null}

      {stats ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500">Medicines / Packs</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.products}</div>
              <div className="text-[11px] text-slate-500">{stats.packs} packs · {stats.formulations} formulations</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500">Companies</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.manufacturers}</div>
              <div className="text-[11px] text-slate-500">Distinct manufacturers</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500">Categories</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.categoriesCount}</div>
              <div className="text-[11px] text-slate-500">Therapeutic classes</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500">Active Ingredients</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.ingredients}</div>
              <div className="text-[11px] text-slate-500">{stats.nlemPacks} NLEM · {stats.bannedProducts} banned</div>
            </Card>
            <Card className="p-4">
              <div className="text-xs font-medium text-slate-500">Data Sources</div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.sources.length}</div>
              <div className="truncate text-[11px] text-slate-500">
                {stats.sources.map((s) => `${s.sourceName} (${s.count})`).join(', ') || 'None'}
              </div>
            </Card>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">Breakdown:</span>
            {stats.schedules.map((s) => (
              <Badge key={s.scheduleClass} tone="info">Schedule {s.scheduleClass}: {s.count}</Badge>
            ))}
            {stats.dosageForms.map((d) => (
              <Badge key={d.dosageForm} tone="neutral">{d.dosageForm}: {d.count}</Badge>
            ))}
            {stats.candidatesByStatus.map((c) => (
              <Badge key={c.status} tone={c.status === 'APPROVED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'}>
                Queue {c.status}: {c.count}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}

      {canIngest ? (
        <Card className="space-y-3 border-teal-200 bg-teal-50/40 dark:border-teal-900/60 dark:bg-teal-950/20">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <DownloadCloud className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Pull Live Data from Free Public &amp; Open-Source APIs
            </h2>
            <p className="text-xs text-slate-500">
              No API key required. Fetched records land in the Verification Queue below with full provenance and require human curator approval before publishing.
            </p>
          </div>
          <form onSubmit={onFetchPublicApi} className="grid gap-3 md:grid-cols-5">
            <Select value={apiProvider} onChange={(e) => setApiProvider(e.target.value as 'OPENFDA' | 'RXNORM' | 'DAILYMED' | 'PUBCHEM')}>
              <option value="OPENFDA">OpenFDA NDC (CC0)</option>
              <option value="RXNORM">NIH RxNorm / RxNav</option>
              <option value="DAILYMED">NIH DailyMed SPL</option>
              <option value="PUBCHEM">NCBI PubChem Compounds</option>
            </Select>
            <Input
              className="md:col-span-2"
              placeholder="Medicine or generic name (e.g. metformin, amoxicillin)"
              required
              value={apiQuery}
              onChange={(e) => setApiQuery(e.target.value)}
            />
            <Input
              type="number"
              min={1}
              max={15}
              value={apiLimit}
              onChange={(e) => setApiLimit(Number(e.target.value))}
            />
            <Button type="submit" disabled={fetchingApi}>
              {fetchingApi ? 'Fetching...' : 'Fetch & Queue'}
            </Button>
          </form>
        </Card>
      ) : null}

      {showBulk && canIngest ? (
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Bulk CSV Import (Jan Aushadhi / NLEM / CDSCO / Open-Source Datasets)</h2>
          <p className="text-xs text-slate-500">
            Paste CSV with header: <code className="font-mono">sourceRecordId,brandName,manufacturerName,innName,strengthValue,strengthUnit,dosageForm,scheduleClass,mrpReference</code> (up to 200 rows per batch).
          </p>
          <form onSubmit={onBulkImportCsv} className="space-y-3">
            <div className="grid gap-3 md:grid-cols-2">
              <Select value={bulkSource} onChange={(e) => setBulkSource(e.target.value as typeof bulkSource)}>
                <option value="JAN_AUSHADHI">Jan Aushadhi (PMBJP)</option>
                <option value="NLEM">NLEM Official List</option>
                <option value="CDSCO">CDSCO Official</option>
                <option value="NPPA">NPPA Price List</option>
                <option value="OPENSOURCE_DATASET">Open-License Dataset</option>
              </Select>
              <Input
                type="url"
                placeholder="Source URL / License Reference (optional)"
                value={bulkSourceUrl}
                onChange={(e) => setBulkSourceUrl(e.target.value)}
              />
            </div>
            <textarea
              className="w-full rounded-lg border border-slate-300 bg-white p-2.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              rows={5}
              value={bulkCsv}
              onChange={(e) => setBulkCsv(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowBulk(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={importingBulk}>
                {importingBulk ? 'Importing...' : 'Queue CSV Rows'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        {providers.map((p) => (
          <Card key={p.id}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold">{p.name}</div>
              <Badge tone={p.status === 'LIVE' || p.status === 'READY' || p.status === 'CONFIGURED' ? 'success' : 'warning'}>
                {p.status}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">{p.notes}</p>
          </Card>
        ))}
      </div>

      {showSubmit ? (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Submit Source Candidate for Curation Queue</h2>
          <form onSubmit={onSubmitCandidate} className="grid gap-3 md:grid-cols-4">
            <Select value={sourceName} onChange={(e) => setSourceName(e.target.value)}>
              <option value="CDSCO">CDSCO Official</option>
              <option value="NPPA">NPPA / NLEM</option>
              <option value="JAN_AUSHADHI">Jan Aushadhi (PMBJP)</option>
              <option value="OPENFDA">OpenFDA (CC0)</option>
              <option value="RXNORM">NIH RxNorm</option>
              <option value="DAILYMED">NIH DailyMed</option>
              <option value="PUBCHEM">NCBI PubChem</option>
              <option value="OPENSOURCE_DATASET">Open-License Dataset</option>
              <option value="MANUAL_CURATION">Manual Pack Insert</option>
              <option value="DRUGSETU">DrugSetu</option>
            </Select>
            <Input placeholder="Source Record ID *" required value={sourceRecordId} onChange={(e) => setSourceRecordId(e.target.value)} />
            <Input placeholder="Brand Name *" required value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            <Input placeholder="Manufacturer Name *" required value={manufacturerName} onChange={(e) => setManufacturerName(e.target.value)} />
            <Input placeholder="Active Ingredient (INN) *" required value={innName} onChange={(e) => setInnName(e.target.value)} />
            <Input placeholder="Salt Form (optional)" value={saltName} onChange={(e) => setSaltName(e.target.value)} />
            <Input type="number" step="0.01" placeholder="Strength *" required value={strengthValue} onChange={(e) => setStrengthValue(e.target.value)} />
            <Input placeholder="Unit (mg/mcg/ml)" required value={strengthUnit} onChange={(e) => setStrengthUnit(e.target.value)} />
            <Input placeholder="Dosage Form" required value={dosageForm} onChange={(e) => setDosageForm(e.target.value)} />
            <Select value={releaseCharacteristic} onChange={(e) => setReleaseCharacteristic(e.target.value)}>
              <option value="IR">IR (Immediate Release)</option>
              <option value="SR">SR (Sustained Release)</option>
              <option value="XR">XR / ER</option>
              <option value="DR">DR (Delayed / Enteric)</option>
            </Select>
            <Select value={scheduleClass} onChange={(e) => setScheduleClass(e.target.value)}>
              <option value="OTC">OTC</option>
              <option value="H">Schedule H</option>
              <option value="H1">Schedule H1</option>
              <option value="X">Schedule X</option>
              <option value="C_C1">Schedule C/C1</option>
              <option value="NDPS">NDPS</option>
            </Select>
            <Input placeholder="Therapeutic Class (e.g. Analgesic)" value={therapeuticClass} onChange={(e) => setTherapeuticClass(e.target.value)} />
            <div className="md:col-span-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowSubmit(false)}>Cancel</Button>
              <Button type="submit">Submit to Queue</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-3 text-base font-semibold">Ingestion Verification Queue ({candidates.length})</h2>
        {loading ? (
          <LoadingState />
        ) : candidates.length === 0 ? (
          <EmptyState title="Queue is empty" description="Submit official CDSCO/NPPA/licensed records for curator review." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Brand</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Duplicate Check</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Curator Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {candidates.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-semibold">{c.brandName}</td>
                    <td className="py-2.5 pr-4">{c.sourceName} · <span className="font-mono">{c.sourceRecordId}</span></td>
                    <td className="py-2.5 pr-4">
                      {c.duplicateProductId ? <Badge tone="warning">Possible Duplicate</Badge> : <Badge tone="neutral">New</Badge>}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={c.status === 'APPROVED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'}>
                        {c.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right space-x-1">
                      {c.status === 'PENDING_REVIEW' && canCurate ? (
                        <>
                          <Button size="sm" onClick={() => onReview(c.id, 'APPROVE')}><Check className="h-3.5 w-3.5" /> Approve</Button>
                          <Button size="sm" variant="danger" onClick={() => onReview(c.id, 'REJECT')}><X className="h-3.5 w-3.5" /></Button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Verified Global Catalog Packs ({packs.length})</h2>
        {packs.length === 0 ? (
          <EmptyState title="No verified global packs yet" description="Approve candidates above to populate the verified catalog." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Brand</th>
                  <th className="py-2 pr-4">Composition</th>
                  <th className="py-2 pr-4">Form / Release</th>
                  <th className="py-2 pr-4">Manufacturer</th>
                  <th className="py-2 pr-4">Regulatory</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {packs.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-semibold">{p.brandName} ({p.packLabel})</td>
                    <td className="py-2.5 pr-4">{p.compositionSummary}</td>
                    <td className="py-2.5 pr-4">{p.dosageForm} · {p.releaseCharacteristic}</td>
                    <td className="py-2.5 pr-4">{p.manufacturerName}</td>
                    <td className="py-2.5 pr-4 space-x-1">
                      <Badge tone="info">Sch {p.scheduleClass}</Badge>
                      {p.isBanned ? <Badge tone="danger">BANNED</Badge> : null}
                    </td>
                    <td className="py-2.5 text-right">
                      {canCurate ? (
                        <Button size="sm" variant={p.isBanned ? 'outline' : 'danger'} onClick={() => toggleBan(p)}>
                          {p.isBanned ? 'Lift Ban' : 'Flag Banned'}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
