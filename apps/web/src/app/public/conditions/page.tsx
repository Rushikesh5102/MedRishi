'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import type { MedicalConditionReferenceDto } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, Input, LoadingState } from '@medrishi/ui';
import { apiRequest } from '@/lib/api';

export default function PublicConditionsPage() {
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<MedicalConditionReferenceDto[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (q = '') => {
    setLoading(true);
    try {
      const res = await apiRequest<MedicalConditionReferenceDto[]>(
        `/public/conditions${q ? `?q=${encodeURIComponent(q)}` : ''}`,
      );
      setItems(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Educational Disease &amp; Medical Reference</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Verified educational summaries, clinical guideline overviews, and safety warnings.
        </p>
      </div>

      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void load(query);
          }}
          className="flex gap-2"
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search condition (e.g., Diabetes, Hypertension, Asthma)..."
          />
          <Button type="submit">
            <Search className="mr-1.5 h-4 w-4" />
            Search
          </Button>
        </form>
      </Card>

      {loading ? (
        <LoadingState label="Loading educational condition references..." />
      ) : items.length === 0 ? (
        <EmptyState title="No matching conditions" description="Try another search term." />
      ) : (
        <div className="space-y-4">
          {items.map((c) => (
            <Card key={c.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{c.name}</h2>
                  <div className="text-xs text-slate-500">
                    {c.category} {c.icd10Code ? `• ICD-10: ${c.icd10Code}` : ''} • {c.sourceReference}
                  </div>
                </div>
                <Badge tone="success">Verified Reference</Badge>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300">{c.summary}</p>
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
