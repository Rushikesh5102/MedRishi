'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search, ShieldAlert } from 'lucide-react';
import type { MedicalConditionReferenceDto } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, Input, LoadingState } from '@medrishi/ui';
import { useTenantAuth } from '@/components/pharmacy-shell';
import { apiRequest } from '@/lib/api';

export default function ConditionsReferencePage() {
  const { token } = useTenantAuth();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MedicalConditionReferenceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(
    async (q = '') => {
      if (!token) return;
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<MedicalConditionReferenceDto[]>(
          `/app/conditions${q ? `?q=${encodeURIComponent(q)}` : ''}`,
          { token },
        );
        setItems(res);
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void search();
  }, [search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Educational Disease & Medical Reference</h1>
        <p className="text-sm text-slate-500">
          Verified clinical guideline summaries and therapeutic class references. Strictly non-prescriptive.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <strong>Regulatory Boundary:</strong> This module provides educational reference material only. It does not prescribe medicines, recommend self-medication, or authorize substitution under Pharmacy Practice Regulations 2015.
        </div>
      </div>

      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search(query);
          }}
          className="flex gap-2"
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search condition (e.g., Diabetes, Hypertension, Asthma, E11)..."
          />
          <Button type="submit">
            <Search className="mr-1.5 h-4 w-4" />
            Search
          </Button>
        </form>
      </Card>

      {loading && <LoadingState label="Loading verified medical references..." />}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {!loading && items.length === 0 ? (
        <EmptyState title="No matching condition references" description="Try another condition name or ICD-10 code." />
      ) : (
        <div className="grid gap-4">
          {items.map((c) => (
            <Card key={c.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{c.name}</h2>
                  <div className="text-xs text-slate-500">
                    {c.category} {c.icd10Code ? `• ICD-10: ${c.icd10Code}` : ''} • Source: {c.sourceReference}
                  </div>
                </div>
                <Badge tone={c.isVerified ? 'success' : 'warning'}>
                  {c.isVerified ? 'Verified Reference' : 'Unverified'}
                </Badge>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300">{c.summary}</p>

              {c.types.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-500">Condition Types</div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {c.types.map((t) => (
                      <Badge key={t} tone="neutral">
                        {t}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {c.medicineCategories.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-500">
                    Educational Medicine Categories (Non-Prescriptive)
                  </div>
                  <ul className="mt-1 list-disc pl-5 text-xs text-slate-700 dark:text-slate-300">
                    {c.medicineCategories.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <strong>Guideline Summary:</strong> {c.guidelinesSummary}
              </div>

              {c.safetyWarnings.length > 0 && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <strong>Important Warnings:</strong>
                  <ul className="mt-1 list-disc pl-4">
                    {c.safetyWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
