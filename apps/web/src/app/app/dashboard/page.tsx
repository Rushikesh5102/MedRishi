'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Card, ErrorState, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface TenantDashboardDto {
  organization: {
    id: string;
    name: string;
    legalEntityName: string;
    slug: string;
    status: string;
    planCode: string;
    gstAatoTier: string;
  };
  activeBranchId: string | null;
  counts: {
    branches: number;
    employees: number;
    roles: number;
    activeSessions: number;
  };
  implementedPhase: string;
  upcomingModules: string[];
}

export default function PharmacyDashboardPage() {
  const { token, activeBranchId, profile } = useTenantAuth();
  const [data, setData] = useState<TenantDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<TenantDashboardDto>('/app/dashboard', {
        token,
        branchId: activeBranchId,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingState label="Loading organization dashboard..." />;
  if (error || !data) return <ErrorState message={error ?? 'No dashboard data'} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{data.organization.name}</h1>
          <p className="text-sm text-slate-500">
            {data.organization.legalEntityName} · Plan: {data.organization.planCode} · GST Tier: {data.organization.gstAatoTier}
          </p>
        </div>
        <Badge tone={data.organization.status === 'ACTIVE' ? 'success' : 'warning'}>
          {data.organization.status}
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs font-medium text-slate-500">Total Branches</div>
          <div className="mt-2 text-2xl font-bold">{data.counts.branches}</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Employees</div>
          <div className="mt-2 text-2xl font-bold">{data.counts.employees}</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Configured Roles</div>
          <div className="mt-2 text-2xl font-bold">{data.counts.roles}</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Active Sessions</div>
          <div className="mt-2 text-2xl font-bold">{data.counts.activeSessions}</div>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold">Effective RBAC Permissions ({profile?.permissions.length ?? 0})</h2>
          <p className="mt-1 text-xs text-slate-500">
            Enforced server-side on every endpoint alongside PostgreSQL Row-Level Security.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {profile?.permissions.map((perm) => (
              <Badge key={perm} tone="info">{perm}</Badge>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">Phase 2 Foundation Status</h2>
          <p className="mt-1 text-xs text-slate-500">
            Operational modules are deliberately gated by roadmap phase — zero placeholder business figures.
          </p>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
            {data.upcomingModules.map((mod) => (
              <li key={mod} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <span>{mod}</span>
                <Badge tone="neutral">Scheduled</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
