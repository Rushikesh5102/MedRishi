'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Send, ShieldAlert, Sparkles } from 'lucide-react';
import type { AiProviderMode, AiQueryResponse } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, Input } from '@medrishi/ui';
import { useTenantAuth } from '@/components/pharmacy-shell';
import { apiRequest } from '@/lib/api';

interface ProviderStatus {
  configuredProvider: AiProviderMode;
  externalLlmEnabled: boolean;
  modelName: string;
}

interface AiHistoryRow {
  id: string;
  queryText: string;
  intent: string;
  providerUsed: string;
  answerText: string;
  confidenceScore: string | number;
  createdAt: string;
}

const SAMPLE_PROMPTS = [
  'Which medicines are out of stock?',
  'Which medicines expire in the next 60 days?',
  'Show dead stock items',
  'What are our last 30 days sales?',
  'Show outstanding supplier payables',
  'Explain Type 2 Diabetes Mellitus guidelines',
  'Explain CDSCO Schedule H1 compliance',
];

export default function AiAssistantPage() {
  const { token, activeBranchId } = useTenantAuth();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [result, setResult] = useState<AiQueryResponse | null>(null);
  const [history, setHistory] = useState<AiHistoryRow[]>([]);

  const loadMetadata = useCallback(async () => {
    if (!token) return;
    try {
      const [status, hist] = await Promise.all([
        apiRequest<ProviderStatus>('/app/ai/status', { token }),
        apiRequest<AiHistoryRow[]>('/app/ai/history', { token }),
      ]);
      setProviderStatus(status);
      setHistory(hist);
    } catch {
      // ignore initial metadata load error
    }
  }, [token]);

  useEffect(() => {
    void loadMetadata();
  }, [loadMetadata]);

  async function runQuery(promptText: string) {
    if (!token || !activeBranchId || !promptText.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<AiQueryResponse>(`/app/branches/${activeBranchId}/ai/query`, {
        method: 'POST',
        token,
        body: { query: promptText.trim(), branchId: activeBranchId },
      });
      setResult(res);
      setQuery(promptText.trim());
      await loadMetadata();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">AI Pharmacy Assistant</h1>
          <p className="text-sm text-slate-500">
            Permission-aware, read-only natural language queries over branch inventory, sales, payables, and verified medical references.
          </p>
        </div>
        {providerStatus ? (
          <Badge tone={providerStatus.externalLlmEnabled ? 'success' : 'info'}>
            {providerStatus.configuredProvider} ({providerStatus.modelName})
          </Badge>
        ) : null}
      </div>

      <Card className="p-5 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runQuery(query);
          }}
          className="flex gap-2"
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about expiring batches, out-of-stock items, sales, supplier payables, or clinical references..."
          />
          <Button type="submit" disabled={loading || !query.trim()}>
            <Send className="mr-1.5 h-4 w-4" />
            {loading ? 'Querying...' : 'Ask'}
          </Button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SAMPLE_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => void runQuery(p)}
              className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {p}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
      </Card>

      {result && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-teal-600" />
              <span className="text-sm font-semibold">Verified Response</span>
              <Badge tone="info">{result.intent}</Badge>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <Badge tone="neutral">{result.providerUsed}</Badge>
              <Badge tone={result.confidenceScore >= 0.85 ? 'success' : 'warning'}>
                Confidence: {(result.confidenceScore * 100).toFixed(0)}%
              </Badge>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">{result.answer}</p>

          {result.safetyDisclaimer && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{result.safetyDisclaimer}</span>
            </div>
          )}

          {result.citations.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Source Citations
              </div>
              <div className="flex flex-wrap gap-2">
                {result.citations.map((c, idx) => (
                  <Badge key={idx} tone={c.verified ? 'success' : 'warning'}>
                    {c.sourceType}: {c.label}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {result.structuredData && (
            <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900">
              <summary className="cursor-pointer font-medium text-slate-700 dark:text-slate-300">
                View Structured Grounding Data
              </summary>
              <pre className="mt-2 max-h-72 overflow-auto text-[11px] text-slate-600 dark:text-slate-400">
                {JSON.stringify(result.structuredData, null, 2)}
              </pre>
            </details>
          )}
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Recent Query History</h2>
        {history.length === 0 ? (
          <EmptyState title="No AI queries yet" description="Ask a question above to inspect grounded pharmacy insights." />
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {history.map((h) => (
              <div key={h.id} className="py-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{h.queryText}</span>
                  <div className="flex items-center gap-2 text-xs">
                    <Badge tone="info">{h.intent}</Badge>
                    <span className="text-slate-500">{new Date(h.createdAt).toLocaleString()}</span>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{h.answerText}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
