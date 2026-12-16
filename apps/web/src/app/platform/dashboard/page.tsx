'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Card, ErrorState, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface PlatformDashboardData {
  metrics: {
    totalOrganizations: number;
    activeOrganizations: number;
    trialOrganizations: number;
    suspendedOrganizations: number;
    totalBranches: number;
    totalEmployees: number;
    platformUsersCount: number;
    platformAuditEventsCount: number;
  };
  systemHealth: {
    postgres: 'UP' | 'DOWN';
    redis: 'UP' | 'DOWN';
    uptimeSeconds: number;
  };
}

export default function PlatformDashboardPage() {
  const { token } = usePlatformAuth();
  const [data, setData] = useState<PlatformDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PlatformDashboardData>('/platform/dashboard', { token });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load platform dashboard');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading platform telemetry..." />;
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const statCards = [
    { label: 'Total Organizations', value: data.metrics.totalOrganizations },
    { label: 'Active Orgs', value: data.metrics.activeOrganizations },
    { label: 'Trial / Suspended', value: `${data.metrics.trialOrganizations} / ${data.metrics.suspendedOrganizations}` },
    { label: 'Total Branches', value: data.metrics.totalBranches },
    { label: 'Total Tenant Users', value: data.metrics.totalEmployees },
    { label: 'Platform Operators', value: data.metrics.platformUsersCount },
    { label: 'Platform Audit Events', value: data.metrics.platformAuditEventsCount },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Platform Overview</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Real-time SaaS tenant counts and infrastructure health. Private pharmacy records remain isolated.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((c) => (
          <Card key={c.label}>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</div>
            <div className="mt-2 text-2xl font-bold">{c.value}</div>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="text-base font-semibold">System Health & Dependencies</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium">PostgreSQL 16 (RLS)</span>
            <Badge tone={data.systemHealth.postgres === 'UP' ? 'success' : 'danger'}>
              {data.systemHealth.postgres}
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium">Redis 7 (Sessions/Rate Limit)</span>
            <Badge tone={data.systemHealth.redis === 'UP' ? 'success' : 'danger'}>
              {data.systemHealth.redis}
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium">API Uptime</span>
            <Badge tone="info">{data.systemHealth.uptimeSeconds}s</Badge>
          </div>
        </div>
      </Card>
    </div>
  );
}
