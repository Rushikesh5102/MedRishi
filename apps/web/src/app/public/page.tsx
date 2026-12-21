'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Database, FlaskConical, GitCompare, Info, Layers, Pill, Search, ShieldAlert, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Input, LoadingState, Select } from '@medrishi/ui';
import { apiRequest } from '@/lib/api';

interface PublicMedicineItem {
  packId: string;
  productId: string;
  brandName: string;
  compositionSummary: string;
  dosageForm: string;
  route: string;
  releaseCharacteristic: string;
  manufacturerName: string;
  packLabel: string;
  unitsPerPack: number;
  gtinBarcode: string | null;
  mrpReference: number | null;
  nppaCeilingPrice: number | null;
  isNlemScheduled: boolean;
  scheduleClass: string;
  isBanned: boolean;
  banNotificationRef: string | null;
  verificationStatus: string;
  sourceName?: string | null;
  category?: string | null;
  usageSummary?: string | null;
  sideEffects?: string | null;
}

interface SimilarMedicineRow {
  packId: string;
  productId: string;
  brandName: string;
  compositionSummary: string;
  dosageForm: string;
  route: string;
  releaseCharacteristic: string;
  manufacturerName: string;
  packLabel: string;
  scheduleClass: string;
}

interface SimilarMedicinesResponse {
  selected: SimilarMedicineRow & {
    sourceName: string | null;
    sourceUrl: string | null;
    category: string | null;
    usageSummary: string | null;
    sideEffects: string | null;
  };
  exactSameComposition: SimilarMedicineRow[];
  relatedSameIngredient: SimilarMedicineRow[];
  safetyNotice: string;
}

interface PublicCatalogStats {
  products: number;
  packs: number;
  formulations: number;
  ingredients: number;
  manufacturers: number;
  categoriesCount: number;
  nlemPacks: number;
  bannedProducts: number;
  conditionsCount: number;
  schedules: Array<{ scheduleClass: string; count: number }>;
  dosageForms: Array<{ dosageForm: string; count: number }>;
  sources: Array<{ sourceName: string; count: number }>;
  topCategories: Array<{ name: string; count: number }>;
}

export default function PublicMedicineSearchPage() {
  const [query, setQuery] = useState('');
  const [searchType, setSearchType] = useState<'all' | 'brand' | 'salt' | 'manufacturer' | 'barcode'>('all');
  const [items, setItems] = useState<PublicMedicineItem[]>([]);
  const [stats, setStats] = useState<PublicCatalogStats | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compared, setCompared] = useState<PublicMedicineItem[] | null>(null);
  const [similarData, setSimilarData] = useState<SimilarMedicinesResponse | null>(null);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string, type: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ items: PublicMedicineItem[] }>(
        `/public/medicines/search?q=${encodeURIComponent(q)}&type=${encodeURIComponent(type)}`,
      );
      setItems(res.items);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void runSearch('', 'all');
    apiRequest<PublicCatalogStats>('/public/catalog/stats')
      .then((res) => setStats(res))
      .catch(() => {
        // Non-blocking optional stats banner
      });
  }, [runSearch]);

  function toggleCompare(packId: string) {
    setCompareIds((prev) =>
      prev.includes(packId) ? prev.filter((id) => id !== packId) : prev.length < 4 ? [...prev, packId] : prev,
    );
  }

  async function runCompare() {
    if (compareIds.length < 2) return;
    try {
      const res = await apiRequest<{ packs: PublicMedicineItem[] }>(
        `/public/medicines/compare?ids=${compareIds.join(',')}`,
      );
      setCompared(res.packs);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function openSimilar(packId: string) {
    setSimilarLoading(true);
    setSimilarData(null);
    try {
      const res = await apiRequest<SimilarMedicinesResponse>(`/public/medicines/packs/${packId}/similar`);
      setSimilarData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSimilarLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Elevated Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-teal-200/70 bg-gradient-to-br from-slate-900 via-teal-950 to-slate-900 p-6 text-white shadow-lg sm:p-8 dark:border-teal-800/50">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-60 w-60 rounded-full bg-teal-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 h-60 w-60 rounded-full bg-cyan-500/15 blur-3xl"
        />
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-teal-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Global Medicine Intelligence
          </div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Public Medicine Search &amp; Transparency
          </h1>
          <p className="text-sm text-slate-300 sm:text-base">
            Search verified Indian &amp; global medicines by brand name, exact salt composition, manufacturer, or use — and instantly find medicines with the same salt composition. Prices are intentionally excluded from open reference data.
          </p>
        </div>

        {/* Live Database Coverage Stats */}
        {stats ? (
          <div className="relative z-10 mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[11px] text-teal-300">
                <Pill className="h-3.5 w-3.5" /> Medicines
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.products}</div>
              <div className="text-[10px] text-slate-400">{stats.packs} packs</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[11px] text-cyan-300">
                <Building2 className="h-3.5 w-3.5" /> Companies
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.manufacturers}</div>
              <div className="text-[10px] text-slate-400">Manufacturers</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                <Layers className="h-3.5 w-3.5" /> Categories
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.categoriesCount}</div>
              <div className="text-[10px] text-slate-400">Therapeutic classes</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[11px] text-sky-300">
                <FlaskConical className="h-3.5 w-3.5" /> Ingredients
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.ingredients}</div>
              <div className="text-[10px] text-slate-400">{stats.formulations} formulations</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[11px] text-amber-300">
                <Database className="h-3.5 w-3.5" /> Data Sources
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.sources.length}</div>
              <div className="text-[10px] text-slate-400 truncate">
                {stats.sources.map((s) => s.sourceName).join(', ') || 'Curated'}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[11px] text-fuchsia-300">
                <ShieldCheck className="h-3.5 w-3.5" /> NLEM / Guides
              </div>
              <div className="mt-1 text-2xl font-bold tabular-nums">{stats.nlemPacks}</div>
              <div className="text-[10px] text-slate-400">{stats.conditionsCount} condition guides</div>
            </div>
          </div>
        ) : null}
      </section>

      {stats && stats.schedules.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-800 dark:text-slate-200">Live Catalog Breakdown:</span>
          {stats.schedules.map((s) => (
            <Badge key={s.scheduleClass} tone="info">Schedule {s.scheduleClass}: {s.count}</Badge>
          ))}
          {stats.dosageForms.map((d) => (
            <Badge key={d.dosageForm} tone="neutral">{d.dosageForm}: {d.count}</Badge>
          ))}
          {stats.sources.map((s) => (
            <Badge key={s.sourceName} tone="success">{s.sourceName}: {s.count}</Badge>
          ))}
        </div>
      ) : null}

      <Card className="border-slate-200/80 bg-white/90 p-4 shadow-sm surface-glass dark:border-slate-800 dark:bg-slate-900/90">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query, searchType);
          }}
          className="flex flex-wrap gap-2"
        >
          <Select
            value={searchType}
            onChange={(e) => setSearchType(e.target.value as typeof searchType)}
            className="w-44"
          >
            <option value="all">All Fields</option>
            <option value="brand">Brand Name</option>
            <option value="salt">Generic Composition</option>
            <option value="manufacturer">Manufacturer</option>
            <option value="barcode">Barcode (GTIN)</option>
          </Select>
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search e.g. Augmentin, Azithral, Metformin, Paracetamol, Cipla..."
            className="flex-1 min-w-[220px]"
          />
          <Button type="submit">
            <Search className="mr-1.5 h-4 w-4" />
            Search
          </Button>
          {compareIds.length >= 2 && (
            <Button type="button" variant="secondary" onClick={() => void runCompare()}>
              <GitCompare className="mr-1.5 h-4 w-4" />
              Compare ({compareIds.length})
            </Button>
          )}
        </form>
      </Card>

      {compared && (
        <Card className="p-5 space-y-3 border-teal-300">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Side-by-Side Medicine Comparison</h2>
            <button
              type="button"
              onClick={() => setCompared(null)}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Close
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Brand</th>
                  <th className="py-2 pr-3">Composition</th>
                  <th className="py-2 pr-3">Formulation</th>
                  <th className="py-2 pr-3">Manufacturer</th>
                  <th className="py-2 pr-3">Schedule</th>
                  <th className="py-2 pr-3">MRP Ref</th>
                  <th className="py-2 pr-3">NPPA Ceiling</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {compared.map((c) => (
                  <tr key={c.packId}>
                    <td className="py-2 pr-3 font-semibold">{c.brandName}</td>
                    <td className="py-2 pr-3">{c.compositionSummary}</td>
                    <td className="py-2 pr-3">
                      {c.dosageForm} ({c.releaseCharacteristic}) • {c.packLabel}
                    </td>
                    <td className="py-2 pr-3">{c.manufacturerName}</td>
                    <td className="py-2 pr-3">{c.scheduleClass}</td>
                    <td className="py-2 pr-3">{c.mrpReference !== null ? `INR ${c.mrpReference}` : '—'}</td>
                    <td className="py-2 pr-3">{c.nppaCeilingPrice !== null ? `INR ${c.nppaCeilingPrice}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState label="Searching Global Medicine Database..." />
      ) : items.length === 0 ? (
        <EmptyState
          title="No public medicine records matched"
          description="Try searching by active ingredient, brand name, manufacturer, or GTIN barcode."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <Card key={item.packId} className="p-5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{item.brandName}</h2>
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    {item.compositionSummary}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <Badge tone={item.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                    {item.verificationStatus}
                  </Badge>
                  {item.isBanned && <Badge tone="danger">BANNED</Badge>}
                </div>
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                <div>
                  <strong>Form:</strong> {item.dosageForm} ({item.route}, {item.releaseCharacteristic}) • {item.packLabel}
                </div>
                <div>
                  <strong>Manufacturer:</strong> {item.manufacturerName}
                </div>
                {item.category ? (
                  <div>
                    <strong>Category:</strong> {item.category}
                  </div>
                ) : null}
                {item.usageSummary ? (
                  <p className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                    <Info className="mr-1 inline h-3 w-3 text-teal-600 dark:text-teal-400" />
                    {item.usageSummary}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-3">
                  <span>
                    <strong>Schedule:</strong> {item.scheduleClass}
                  </span>
                  {item.sourceName ? (
                    <span>
                      <strong>Source:</strong> {item.sourceName}
                    </span>
                  ) : null}
                  {item.mrpReference !== null && (
                    <span>
                      <strong>MRP Ref:</strong> INR {item.mrpReference}
                    </span>
                  )}
                  {item.nppaCeilingPrice !== null && (
                    <span>
                      <strong>NPPA Ceiling:</strong> INR {item.nppaCeilingPrice}
                    </span>
                  )}
                  {item.gtinBarcode && (
                    <span>
                      <strong>Barcode:</strong> {item.gtinBarcode}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button size="sm" variant="outline" onClick={() => void openSimilar(item.packId)}>
                  <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Find Similar &amp; Uses
                </Button>
                <button
                  type="button"
                  onClick={() => toggleCompare(item.packId)}
                  className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                >
                  {compareIds.includes(item.packId) ? 'Remove from compare' : '+ Compare (2–4)'}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Find Similar Medicines & Usage Modal */}
      {similarLoading || similarData ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Similar Medicines and Usage Reference"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => {
            setSimilarData(null);
            setSimilarLoading(false);
          }}
        >
          <div
            className="max-h-[86vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold">
                  {similarData ? similarData.selected.brandName : 'Loading similar medicines...'}
                </h2>
                {similarData ? (
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    {similarData.selected.compositionSummary} · {similarData.selected.dosageForm} ({similarData.selected.releaseCharacteristic})
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSimilarData(null);
                  setSimilarLoading(false);
                }}
                aria-label="Close"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-4 text-xs">
              {similarLoading ? (
                <LoadingState label="Matching exact salt compositions & related medicines..." />
              ) : similarData ? (
                <>
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{similarData.safetyNotice}</span>
                  </div>

                  {similarData.selected.usageSummary || similarData.selected.sideEffects || similarData.selected.category ? (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">Educational Usage &amp; Details</span>
                        {similarData.selected.category ? <Badge tone="info">{similarData.selected.category}</Badge> : null}
                        {similarData.selected.sourceName ? <Badge tone="neutral">Source: {similarData.selected.sourceName}</Badge> : null}
                      </div>
                      {similarData.selected.usageSummary ? (
                        <p className="leading-relaxed text-slate-700 dark:text-slate-300">
                          <strong>What it is used for:</strong> {similarData.selected.usageSummary}
                        </p>
                      ) : null}
                      {similarData.selected.sideEffects ? (
                        <p className="text-slate-600 dark:text-slate-400">
                          <strong>Common side effects listed:</strong> {similarData.selected.sideEffects}
                        </p>
                      ) : null}
                      {similarData.selected.sourceUrl ? (
                        <a
                          href={similarData.selected.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-400"
                        >
                          View data source attribution ↗
                        </a>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                      Exact Same Salt Composition ({similarData.exactSameComposition.length})
                    </h3>
                    {similarData.exactSameComposition.length === 0 ? (
                      <p className="rounded-lg border border-slate-200 p-3 text-slate-500 dark:border-slate-800">
                        No other brands in the current catalog match this exact salt + strength + dosage form.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {similarData.exactSameComposition.map((m) => (
                          <div key={m.packId} className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/20">
                            <div className="font-semibold text-slate-900 dark:text-white">{m.brandName}</div>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">{m.compositionSummary}</div>
                            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                              {m.manufacturerName} · {m.packLabel}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Related Medicines — Same Ingredient, Different Strength / Form / Combination ({similarData.relatedSameIngredient.length})
                    </h3>
                    <p className="mb-2 text-[11px] text-slate-500">
                      These are NOT exact equivalents. Always check exact strength, combination salts, and dosage form.
                    </p>
                    {similarData.relatedSameIngredient.length === 0 ? (
                      <p className="rounded-lg border border-slate-200 p-3 text-slate-500 dark:border-slate-800">
                        No related ingredient matches found.
                      </p>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {similarData.relatedSameIngredient.map((m) => (
                          <div key={m.packId} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/50">
                            <div className="font-semibold text-slate-900 dark:text-white">{m.brandName}</div>
                            <div className="text-[11px] text-teal-700 dark:text-teal-400">{m.compositionSummary}</div>
                            <div className="mt-1 text-[11px] text-slate-500">
                              {m.dosageForm} ({m.releaseCharacteristic}) · {m.manufacturerName}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
