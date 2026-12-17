'use client';

import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, GitCompare, Plus, Search } from 'lucide-react';
import type { MedicineIntelligenceSearchResponse } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface CompareResult {
  packs: Array<{
    catalogPackId: string;
    brandName: string;
    compositionSummary: string;
    dosageForm: string;
    route: string;
    releaseCharacteristic: string;
    manufacturerName: string;
    packLabel: string;
    mrpReference: number | null;
    nppaCeilingPrice: number | null;
    scheduleClass: string;
    isBanned: boolean;
  }>;
  differences: string[];
}

export default function PharmacyMedicineIntelligencePage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<MedicineIntelligenceSearchResponse | null>(null);
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [compareResult, setCompareResult] = useState<CompareResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const onSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId || !query.trim()) return;
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    setCompareResult(null);
    try {
      const res = await apiRequest<MedicineIntelligenceSearchResponse>(
        `/app/medicines/intelligence/search?q=${encodeURIComponent(query.trim())}`,
        { token, branchId: activeBranchId },
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Search failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleCompare = (packId: string) => {
    setSelectedCompareIds((prev) =>
      prev.includes(packId)
        ? prev.filter((id) => id !== packId)
        : prev.length < 4
          ? [...prev, packId]
          : prev,
    );
  };

  const runCompare = async () => {
    if (!token || selectedCompareIds.length < 2) return;
    setError(null);
    try {
      const res = await apiRequest<CompareResult>(
        `/app/medicines/intelligence/compare?packIds=${selectedCompareIds.join(',')}`,
        { token },
      );
      setCompareResult(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Comparison failed');
    }
  };

  const importToMaster = async (packId: string, brandName: string) => {
    if (!token) return;
    setError(null);
    try {
      await apiRequest(`/app/medicines/intelligence/import/${packId}`, { method: 'POST', token });
      setStatusMsg(`${brandName} linked/imported into your Pharmacy Medicine Master.`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Import failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Medicine Intelligence Engine</h1>
          <p className="text-sm text-slate-500">
            Exact composition matching across inventory and verified global database with strict substitution guardrails.
          </p>
        </div>
        {selectedCompareIds.length >= 2 ? (
          <Button onClick={runCompare}>
            <GitCompare className="h-4 w-4" /> Compare Selected ({selectedCompareIds.length})
          </Button>
        ) : null}
      </div>

      <Card className="p-4">
        <form onSubmit={onSearch} className="flex gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search brand, active salt (INN), or GTIN barcode..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? 'Analyzing...' : 'Search Intelligence'}
          </Button>
        </form>
      </Card>

      {error ? <ErrorState message={error} /> : null}
      {statusMsg ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          {statusMsg}
        </div>
      ) : null}

      {compareResult ? (
        <Card className="space-y-4 border-teal-500">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Side-by-Side Comparison</h2>
            <Button size="sm" variant="outline" onClick={() => setCompareResult(null)}>Close</Button>
          </div>
          <div className="rounded-lg bg-slate-100 p-3 text-xs space-y-1 dark:bg-slate-800">
            {compareResult.differences.map((d, i) => (
              <div key={i}>• {d}</div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Field</th>
                  {compareResult.packs.map((p) => (
                    <th key={p.catalogPackId} className="py-2 pr-4 font-bold">{p.brandName}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                <tr><td className="py-2 pr-4 text-slate-500">Composition</td>{compareResult.packs.map((p) => <td key={p.catalogPackId} className="py-2 pr-4">{p.compositionSummary}</td>)}</tr>
                <tr><td className="py-2 pr-4 text-slate-500">Form / Release</td>{compareResult.packs.map((p) => <td key={p.catalogPackId} className="py-2 pr-4">{p.dosageForm} · {p.releaseCharacteristic} ({p.route})</td>)}</tr>
                <tr><td className="py-2 pr-4 text-slate-500">Manufacturer</td>{compareResult.packs.map((p) => <td key={p.catalogPackId} className="py-2 pr-4">{p.manufacturerName}</td>)}</tr>
                <tr><td className="py-2 pr-4 text-slate-500">Pack / MRP Ref</td>{compareResult.packs.map((p) => <td key={p.catalogPackId} className="py-2 pr-4">{p.packLabel} · {p.mrpReference ? `₹${p.mrpReference}` : '—'}</td>)}</tr>
                <tr><td className="py-2 pr-4 text-slate-500">Schedule / Status</td>{compareResult.packs.map((p) => <td key={p.catalogPackId} className="py-2 pr-4">Sch {p.scheduleClass} {p.isBanned ? '· BANNED' : ''}</td>)}</tr>
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {loading ? <LoadingState label="Evaluating exact compositions across branch and global catalog..." /> : null}

      {result ? (
        <div className="space-y-6">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <AlertTriangle className="mr-1.5 inline h-3.5 w-3.5" />
            {result.substitutionPolicyNotice}
          </div>

          {/* CATEGORY 1 */}
          <Card className="space-y-3 border-emerald-200 dark:border-emerald-900">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
                Category 1: Available in My Inventory ({result.inInventory.length})
              </h2>
            </div>
            {result.inInventory.length === 0 ? (
              <EmptyState title="Not available in active branch" description="Check Category 2 below for exact global matches." />
            ) : (
              <div className="space-y-2 text-xs">
                {result.inInventory.map((item) => (
                  <div key={item.tenantMedicineId} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-sm">{item.brandName}</span> · {item.genericComposition}
                      </div>
                      <Badge tone={item.stockStatus === 'LOW_STOCK' ? 'warning' : 'success'}>
                        {item.totalAvailableUnits} units ({item.stockStatus})
                      </Badge>
                    </div>
                    <div className="mt-1 text-slate-500">
                      Batches: {item.batches.map((b) => `${b.batchNumber} (Exp ${b.expiryDate}, Qty ${b.availableUnits}, MRP ₹${b.mrp})`).join(' | ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* CATEGORY 2 */}
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-teal-700 dark:text-teal-300">
              Category 2: Exact Composition in Global Database — Not in Inventory ({result.globalNotInInventory.length})
            </h2>
            {result.globalNotInInventory.length === 0 ? (
              <p className="text-xs text-slate-500">No unstocked exact-composition global matches.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {result.globalNotInInventory.map((p) => (
                  <div key={p.catalogPackId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <div>
                      <div className="font-semibold text-sm">{p.brandName} ({p.packLabel})</div>
                      <div className="text-slate-500">{p.compositionSummary} · {p.dosageForm} · {p.releaseCharacteristic} · {p.manufacturerName}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => toggleCompare(p.catalogPackId)}>
                        {selectedCompareIds.includes(p.catalogPackId) ? 'Selected' : 'Compare'}
                      </Button>
                      {hasPermission('medicine.create') ? (
                        <Button size="sm" onClick={() => importToMaster(p.catalogPackId, p.brandName)}>
                          <Plus className="h-3.5 w-3.5" /> Add to Master
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* CATEGORY 3 */}
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-amber-700 dark:text-amber-300">
              Category 3: Related Composition Matches ({result.relatedCompositionMatches.length})
            </h2>
            {result.relatedCompositionMatches.length === 0 ? (
              <p className="text-xs text-slate-500">No related salt/strength/formulation variants found.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {result.relatedCompositionMatches.map((p) => (
                  <div key={p.catalogPackId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <div>
                      <div className="font-semibold text-sm">{p.brandName} · {p.compositionSummary}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {(p.varianceReasons ?? []).map((r, i) => (
                          <Badge key={i} tone="warning">{r}</Badge>
                        ))}
                      </div>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => toggleCompare(p.catalogPackId)}>
                      {selectedCompareIds.includes(p.catalogPackId) ? 'Selected' : 'Compare'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* CATEGORY 4 */}
          <Card className="space-y-3">
            <h2 className="text-sm font-bold text-slate-700 dark:text-slate-300">
              Category 4: Therapeutic Alternatives ({result.therapeuticAlternatives.length})
            </h2>
            {result.therapeuticAlternatives.length === 0 ? (
              <p className="text-xs text-slate-500">No different-molecule therapeutic class alternatives found.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {result.therapeuticAlternatives.map((p) => (
                  <div key={p.catalogPackId} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <div className="font-semibold text-sm">{p.brandName} · {p.compositionSummary}</div>
                    <div className="mt-1 text-rose-600 dark:text-rose-400">{p.regulatoryNotice}</div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}
    </div>
  );
}
