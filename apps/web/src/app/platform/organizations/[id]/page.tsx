'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface OrgDetailDto {
  id: string;
  name: string;
  legalEntityName: string;
  slug: string;
  pan: string | null;
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  planCode: string;
  gstAatoTier: string;
  subscriptionStatus: string;
  branchCount: number;
  employeeCount: number;
  createdAt: string;
  privacyNotice: string;
  branches: Array<{
    id: string;
    code: string;
    name: string;
    stateCode: string;
    city: string;
    isActive: boolean;
  }>;
}

export default function PlatformOrgDetailPage() {
  const params = useParams<{ id: string }>();
  const { token, user } = usePlatformAuth();
  const [org, setOrg] = useState<OrgDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextStatus, setNextStatus] = useState('ACTIVE');
  const [reason, setReason] = useState('');
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    if (!token || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<OrgDetailDto>(`/platform/organizations/${params.id}`, { token });
      setOrg(res);
      setNextStatus(res.status);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load organization');
    } finally {
      setLoading(false);
    }
  }, [token, params.id]);

  useEffect(() => {
    load();
  }, [load]);

  const onUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !org) return;
    setUpdating(true);
    try {
      await apiRequest(`/platform/organizations/${org.id}/status`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus, reason },
      });
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error || !org) return <ErrorState message={error ?? 'Not found'} onRetry={load} />;

  const canModify = user?.role === 'SUPER_ADMIN' || user?.role === 'PLATFORM_ENGINEER';

  return (
    <div className="space-y-6">
      <Link href="/platform/organizations" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Organizations
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{org.name}</h1>
          <p className="text-sm text-slate-500">{org.legalEntityName} · {org.slug}</p>
        </div>
        <Badge tone={org.status === 'ACTIVE' ? 'success' : org.status === 'TRIAL' ? 'warning' : 'danger'}>
          {org.status}
        </Badge>
      </div>

      <Card className="border-amber-200 bg-amber-50/60 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        {org.privacyNotice}
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-base font-semibold">Subscription & Metadata</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <dt className="text-slate-500">Plan Tier</dt><dd className="font-medium">{org.planCode}</dd>
            <dt className="text-slate-500">GST AATO Tier</dt><dd className="font-medium">{org.gstAatoTier}</dd>
            <dt className="text-slate-500">Branches</dt><dd className="font-medium">{org.branchCount}</dd>
            <dt className="text-slate-500">Employee Count</dt><dd className="font-medium">{org.employeeCount}</dd>
          </dl>
        </Card>

        {canModify ? (
          <Card>
            <h2 className="mb-3 text-base font-semibold">Account Activation / Suspension</h2>
            <form onSubmit={onUpdateStatus} className="space-y-3">
              <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="TRIAL">TRIAL</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </Select>
              <Input
                required
                placeholder="Audit reason for status change (min 3 chars)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button type="submit" disabled={updating} variant={nextStatus === 'SUSPENDED' ? 'danger' : 'primary'}>
                {updating ? 'Saving...' : 'Update Organization Status'}
              </Button>
            </form>
          </Card>
        ) : null}
      </div>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Branches Overview ({org.branches.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-4">Code</th>
                <th className="py-2 pr-4">Branch Name</th>
                <th className="py-2 pr-4">City / State</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {org.branches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-4 font-mono text-xs">{b.code}</td>
                  <td className="py-2.5 pr-4 font-medium">{b.name}</td>
                  <td className="py-2.5 pr-4">{b.city} ({b.stateCode})</td>
                  <td className="py-2.5">
                    <Badge tone={b.isActive ? 'success' : 'neutral'}>{b.isActive ? 'Active' : 'Inactive'}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
