'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, Building2, FileText, Pill, ShieldCheck, Users } from 'lucide-react';
import { Badge, Card, ErrorState, StatCardSkeleton } from '@medrishi/ui';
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
  const { token, user } = usePlatformAuth();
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

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      </div>
    );
  }
  if (error || !data) return <ErrorState message={error ?? 'No data'} onRetry={load} />;

  const statCards = [
    { label: 'Total Pharmacies', value: data.metrics.totalOrganizations, sub: `${data.metrics.activeOrganizations} active`, href: '/platform/organizations', icon: Building2 },
    { label: 'Trial / Suspended', value: `${data.metrics.trialOrganizations} / ${data.metrics.suspendedOrganizations}`, sub: 'Managed separately', href: '/platform/organizations', icon: Activity },
    { label: 'Total Branches', value: data.metrics.totalBranches, sub: 'RLS isolated', href: '/platform/organizations', icon: Building2 },
    { label: 'Pharmacy Credentials', value: data.metrics.totalEmployees, sub: 'Across all tenants', href: '/platform/organizations', icon: Users },
    { label: 'Platform Operators', value: data.metrics.platformUsersCount, sub: 'Role-perspective RBAC', href: '/platform/users', icon: ShieldCheck },
    { label: 'Audit Events', value: data.metrics.platformAuditEventsCount, sub: 'Immutable ledger', href: '/platform/audit-logs', icon: FileText },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Developer Control Center</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Signed in as <span className="font-medium text-slate-700 dark:text-slate-200">{user?.email}</span> · Role: <Badge tone="info">{user?.role}</Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/platform/organizations" className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700">
            <Building2 className="h-3.5 w-3.5" /> Manage Pharmacies &amp; Access
          </Link>
          <Link href="/platform/catalog" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <Pill className="h-3.5 w-3.5" /> Global Medicine Catalog
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {statCards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href={c.href}>
              <Card className="transition hover:border-teal-500/60 hover:shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</div>
                  <Icon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="mt-2 text-2xl font-bold">{c.value}</div>
                <div className="mt-1 text-[11px] text-slate-500">{c.sub}</div>
              </Card>
            </Link>
          );
        })}
      </div>

      <Card>
        <h2 className="text-base font-semibold">System Health &amp; Isolation Boundary</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium">PostgreSQL 16 (Forced RLS)</span>
            <Badge tone={data.systemHealth.postgres === 'UP' ? 'success' : 'danger'}>
              {data.systemHealth.postgres}
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <span className="text-sm font-medium">Redis 7 (Sessions / Revocation)</span>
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
