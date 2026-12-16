'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Card, EmptyState, ErrorState, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiPagedRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface AuditRow {
  id: string;
  actorDomain: string;
  actorUserId: string | null;
  organizationId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  correlationId: string;
  createdAt: string;
}

export default function PlatformAuditLogsPage() {
  const { token } = usePlatformAuth();
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiPagedRequest<AuditRow[]>('/platform/audit-logs?limit=50', { token });
      setLogs(res.items);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load platform audit logs');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Platform Audit Logs</h1>
        <p className="text-sm text-slate-500">Immutable append-only events scoped to PLATFORM domain via PostgreSQL RLS.</p>
      </div>

      <Card>
        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : logs.length === 0 ? (
          <EmptyState title="No platform audit events" description="Events will appear here as platform actions occur." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Resource</th>
                  <th className="py-2 pr-4">Org Ref</th>
                  <th className="py-2">Correlation ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 pr-4 whitespace-nowrap">{new Date(row.createdAt).toLocaleString()}</td>
                    <td className="py-2.5 pr-4"><Badge tone="info">{row.action}</Badge></td>
                    <td className="py-2.5 pr-4">{row.resourceType} {row.resourceId ? `(${row.resourceId.slice(0, 8)})` : ''}</td>
                    <td className="py-2.5 pr-4 font-mono">{row.organizationId ? row.organizationId.slice(0, 8) : '—'}</td>
                    <td className="py-2.5 font-mono text-slate-500">{row.correlationId}</td>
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
