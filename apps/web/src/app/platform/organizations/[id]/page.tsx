'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, KeyRound, Plus, Shield, ShieldCheck, UserCheck, UserX, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Select, StatCardSkeleton, TableSkeleton } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface PlanLimitsDto {
  planCode: 'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE';
  label: string;
  monthlyPriceInr: number | null;
  annualPriceInr: number | null;
  maxBranches: number | null;
  maxUsers: number | null;
  ocrEnabled: boolean;
  aiAssistantEnabled: boolean;
  multiBranchEnabled: boolean;
  customOverridesEnabled: boolean;
}

interface OrgDetailDto {
  id: string;
  name: string;
  legalEntityName: string;
  slug: string;
  pan: string | null;
  status: 'ACTIVE' | 'TRIAL' | 'SUSPENDED';
  planCode: string;
  planLimits?: PlanLimitsDto;
  gstAatoTier: string;
  subscriptionStatus: string;
  trialEndsAt: string | null;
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

interface OrgRoleDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
}

interface PermCatalogItem {
  key: string;
  module: string;
  description: string;
}

interface OrgCredentialDto {
  id: string;
  email: string;
  fullName: string;
  status: 'ACTIVE' | 'INACTIVE' | 'LOCKED';
  branchAccessScope: 'ALL_BRANCHES' | 'ASSIGNED_BRANCHES';
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: Array<{
    roleId: string;
    roleCode: string;
    roleName: string;
    branchId: string | null;
    branchCode: string | null;
    branchName: string | null;
  }>;
  permissionOverrides: Array<{
    permissionKey: string;
    effect: 'GRANT' | 'DENY';
  }>;
  effectivePermissions: string[];
}

export default function PlatformOrgDetailPage() {
  const params = useParams<{ id: string }>();
  const { token, user } = usePlatformAuth();
  const [tab, setTab] = useState<'credentials' | 'branches' | 'roles' | 'subscription'>('credentials');
  const [org, setOrg] = useState<OrgDetailDto | null>(null);
  const [credentials, setCredentials] = useState<OrgCredentialDto[]>([]);
  const [roles, setRoles] = useState<OrgRoleDto[]>([]);
  const [permCatalog, setPermCatalog] = useState<PermCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Org status update
  const [nextStatus, setNextStatus] = useState('ACTIVE');
  const [reason, setReason] = useState('');
  const [updating, setUpdating] = useState(false);

  // Subscription plan update
  const [nextPlanCode, setNextPlanCode] = useState<'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE'>('STARTER');
  const [nextSubStatus, setNextSubStatus] = useState<'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED'>('ACTIVE');
  const [nextTrialEndsAt, setNextTrialEndsAt] = useState('');
  const [subReason, setSubReason] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  // Create credential form
  const [showAddCred, setShowAddCred] = useState(false);
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPass, setCPass] = useState('');
  const [cRoleId, setCRoleId] = useState('');
  const [cScope, setCScope] = useState<'ALL_BRANCHES' | 'ASSIGNED_BRANCHES'>('ALL_BRANCHES');
  const [cBranchId, setCBranchId] = useState('');
  const [creatingCred, setCreatingCred] = useState(false);

  // Custom permission override modal
  const [editingCred, setEditingCred] = useState<OrgCredentialDto | null>(null);
  const [overrideMap, setOverrideMap] = useState<Record<string, 'DEFAULT' | 'GRANT' | 'DENY'>>({});
  const [savingOverrides, setSavingOverrides] = useState(false);

  const canModify = user?.role === 'SUPER_ADMIN' || user?.role === 'PLATFORM_ENGINEER';

  const load = useCallback(async () => {
    if (!token || !params.id) return;
    setLoading(true);
    setError(null);
    try {
      const orgRes = await apiRequest<OrgDetailDto>(`/platform/organizations/${params.id}`, { token });
      setOrg(orgRes);
      setNextStatus(orgRes.status);
      setNextPlanCode((orgRes.planCode as 'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE') || 'STARTER');
      setNextSubStatus(
        (['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELED'].includes(orgRes.subscriptionStatus)
          ? orgRes.subscriptionStatus
          : 'ACTIVE') as 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED',
      );
      setNextTrialEndsAt(orgRes.trialEndsAt ? orgRes.trialEndsAt.slice(0, 10) : '');
      if (orgRes.branches[0] && !cBranchId) setCBranchId(orgRes.branches[0].id);

      if (canModify) {
        const [credRes, roleRes] = await Promise.all([
          apiRequest<OrgCredentialDto[]>(`/platform/organizations/${params.id}/users`, { token }),
          apiRequest<{ permissionCatalog: PermCatalogItem[]; roles: OrgRoleDto[] }>(
            `/platform/organizations/${params.id}/roles`,
            { token },
          ),
        ]);
        setCredentials(credRes);
        setRoles(roleRes.roles);
        setPermCatalog(roleRes.permissionCatalog);
        if (roleRes.roles[0] && !cRoleId) setCRoleId(roleRes.roles[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load organization');
    } finally {
      setLoading(false);
    }
  }, [token, params.id, canModify, cBranchId, cRoleId]);

  useEffect(() => {
    load();
  }, [load]);

  const onUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !org) return;
    setUpdating(true);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/platform/organizations/${org.id}/status`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus, reason },
      });
      setReason('');
      setStatusMsg(`Organization status updated to ${nextStatus}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    } finally {
      setUpdating(false);
    }
  };

  const onUpdateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !org) return;
    setSavingSub(true);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/platform/organizations/${org.id}/subscription`, {
        method: 'PATCH',
        token,
        body: {
          planCode: nextPlanCode,
          subscriptionStatus: nextSubStatus,
          trialEndsAt: nextTrialEndsAt ? new Date(`${nextTrialEndsAt}T23:59:59.000Z`).toISOString() : null,
          reason: subReason,
        },
      });
      setSubReason('');
      setStatusMsg(`Subscription updated to ${nextPlanCode} (${nextSubStatus}).`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update subscription');
    } finally {
      setSavingSub(false);
    }
  };

  const onCreateCred = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !org) return;
    setCreatingCred(true);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/platform/organizations/${org.id}/users`, {
        method: 'POST',
        token,
        body: {
          fullName: cName,
          email: cEmail,
          password: cPass,
          roleId: cRoleId,
          branchAccessScope: cScope,
          branchIds: cScope === 'ASSIGNED_BRANCHES' && cBranchId ? [cBranchId] : [],
        },
      });
      setCName('');
      setCEmail('');
      setCPass('');
      setShowAddCred(false);
      setStatusMsg('New pharmacy credential created and audited.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create credential');
    } finally {
      setCreatingCred(false);
    }
  };

  const onToggleCredStatus = async (cred: OrgCredentialDto) => {
    if (!token || !org) return;
    const targetStatus = cred.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/platform/organizations/${org.id}/users/${cred.id}/status`, {
        method: 'PATCH',
        token,
        body: { status: targetStatus, reason: `Developer Control Center ${targetStatus.toLowerCase()} action` },
      });
      setStatusMsg(`${cred.email} is now ${targetStatus}${targetStatus === 'INACTIVE' ? ' (active sessions revoked).' : '.'}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update credential status');
    }
  };

  const openCustomizeAccess = (cred: OrgCredentialDto) => {
    const map: Record<string, 'DEFAULT' | 'GRANT' | 'DENY'> = {};
    for (const p of permCatalog) {
      const ov = cred.permissionOverrides.find((x) => x.permissionKey === p.key);
      map[p.key] = ov ? ov.effect : 'DEFAULT';
    }
    setOverrideMap(map);
    setEditingCred(cred);
  };

  const onSaveOverrides = async () => {
    if (!token || !org || !editingCred) return;
    setSavingOverrides(true);
    setError(null);
    setStatusMsg(null);
    try {
      const overrides = Object.entries(overrideMap)
        .filter(([, effect]) => effect === 'GRANT' || effect === 'DENY')
        .map(([permissionKey, effect]) => ({ permissionKey, effect }));
      await apiRequest(`/platform/organizations/${org.id}/users/${editingCred.id}/permissions`, {
        method: 'PATCH',
        token,
        body: { overrides },
      });
      setStatusMsg(`Custom access saved for ${editingCred.email} (${overrides.length} override(s)).`);
      setEditingCred(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save permission overrides');
    } finally {
      setSavingOverrides(false);
    }
  };

  if (loading && !org) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
        <TableSkeleton rows={5} cols={5} />
      </div>
    );
  }
  if (error && !org) return <ErrorState message={error} onRetry={load} />;
  if (!org) return null;

  const activeCreds = credentials.filter((c) => c.status === 'ACTIVE').length;
  const suspendedCreds = credentials.filter((c) => c.status !== 'ACTIVE').length;

  return (
    <div className="space-y-6">
      <Link href="/platform/organizations" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Organizations
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{org.name}</h1>
          <p className="text-sm text-slate-500">{org.legalEntityName} · <span className="font-mono">{org.slug}</span></p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="info">{org.planCode}</Badge>
          <Badge tone={org.status === 'ACTIVE' ? 'success' : org.status === 'TRIAL' ? 'warning' : 'danger'}>
            {org.status}
          </Badge>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs font-medium text-slate-500">Total Credentials</div>
          <div className="mt-1.5 text-2xl font-bold">{org.employeeCount}</div>
          <div className="mt-1 text-xs text-slate-500">{activeCreds} active · {suspendedCreds} suspended</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Branches</div>
          <div className="mt-1.5 text-2xl font-bold">{org.branchCount}</div>
          <div className="mt-1 text-xs text-slate-500">Isolated under org RLS</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Configured Roles</div>
          <div className="mt-1.5 text-2xl font-bold">{roles.length}</div>
          <div className="mt-1 text-xs text-slate-500">{permCatalog.length} granular permissions</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">GST AATO Tier</div>
          <div className="mt-1.5 text-lg font-bold">{org.gstAatoTier}</div>
          <div className="mt-1 text-xs text-slate-500">Subscription: {org.subscriptionStatus}</div>
        </Card>
      </div>

      <Card className="border-amber-200 bg-amber-50/70 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
        {org.privacyNotice} Only credential, role, and permission metadata are accessible here — zero patient PII, prescriptions, or sales ledgers.
      </Card>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {statusMsg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {statusMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={tab === 'credentials' ? 'primary' : 'outline'} onClick={() => setTab('credentials')}>
          <KeyRound className="h-3.5 w-3.5" /> Credentials &amp; Access ({credentials.length})
        </Button>
        <Button size="sm" variant={tab === 'branches' ? 'primary' : 'outline'} onClick={() => setTab('branches')}>
          Branches ({org.branches.length})
        </Button>
        <Button size="sm" variant={tab === 'roles' ? 'primary' : 'outline'} onClick={() => setTab('roles')}>
          <Shield className="h-3.5 w-3.5" /> Role Matrix ({roles.length})
        </Button>
        <Button size="sm" variant={tab === 'subscription' ? 'primary' : 'outline'} onClick={() => setTab('subscription')}>
          Subscription &amp; Status
        </Button>
      </div>

      {tab === 'credentials' ? (
        <div className="space-y-4">
          {canModify ? (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setShowAddCred((v) => !v)}>
                <Plus className="h-3.5 w-3.5" /> {showAddCred ? 'Cancel' : 'Add Pharmacy Credential'}
              </Button>
            </div>
          ) : null}

          {showAddCred ? (
            <Card>
              <h2 className="mb-3 text-sm font-semibold">Create Isolated Credential for {org.name}</h2>
              <form onSubmit={onCreateCred} className="grid gap-3 md:grid-cols-3">
                <Input placeholder="Full Name" required value={cName} onChange={(e) => setCName(e.target.value)} />
                <Input type="email" placeholder="Login Email" required value={cEmail} onChange={(e) => setCEmail(e.target.value)} />
                <Input type="password" placeholder="Password (min 8 chars)" required minLength={8} value={cPass} onChange={(e) => setCPass(e.target.value)} />
                <Select value={cRoleId} onChange={(e) => setCRoleId(e.target.value)} required>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.name} ({r.permissions.length} perms)</option>
                  ))}
                </Select>
                <Select value={cScope} onChange={(e) => setCScope(e.target.value as 'ALL_BRANCHES' | 'ASSIGNED_BRANCHES')}>
                  <option value="ALL_BRANCHES">All Branches in Org</option>
                  <option value="ASSIGNED_BRANCHES">Single Assigned Branch</option>
                </Select>
                {cScope === 'ASSIGNED_BRANCHES' ? (
                  <Select value={cBranchId} onChange={(e) => setCBranchId(e.target.value)} required>
                    {org.branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                    ))}
                  </Select>
                ) : <div />}
                <div className="md:col-span-3 flex justify-end">
                  <Button type="submit" disabled={creatingCred}>{creatingCred ? 'Creating...' : 'Create Credential'}</Button>
                </div>
              </form>
            </Card>
          ) : null}

          <Card>
            {credentials.length === 0 ? (
              <EmptyState title="No credentials found" description="Create a credential or verify your operator permissions." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">User / Login</th>
                      <th className="py-2 pr-3">Role &amp; Branch</th>
                      <th className="py-2 pr-3">Effective Access</th>
                      <th className="py-2 pr-3">MFA / Last Login</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {credentials.map((cred) => (
                      <tr key={cred.id}>
                        <td className="py-3 pr-3">
                          <div className="font-semibold text-slate-900 dark:text-white">{cred.fullName}</div>
                          <div className="text-slate-500">{cred.email}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex flex-wrap gap-1">
                            {cred.roles.map((r, i) => (
                              <Badge key={i} tone="info">{r.roleName}</Badge>
                            ))}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-500">
                            Scope: {cred.branchAccessScope === 'ALL_BRANCHES' ? 'All Branches' : cred.roles.map((r) => r.branchCode).filter(Boolean).join(', ') || 'Assigned'}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium">{cred.effectivePermissions.length} / {permCatalog.length} perms</div>
                          {cred.permissionOverrides.length > 0 ? (
                            <Badge tone="warning" className="mt-1">{cred.permissionOverrides.length} custom override(s)</Badge>
                          ) : (
                            <span className="text-[11px] text-slate-400">Role default</span>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div>MFA: {cred.mfaEnabled ? 'Enabled' : 'Off'}</div>
                          <div className="text-[11px] text-slate-500">
                            {cred.lastLoginAt ? new Date(cred.lastLoginAt).toLocaleString() : 'Never logged in'}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <Badge tone={cred.status === 'ACTIVE' ? 'success' : 'danger'}>{cred.status}</Badge>
                        </td>
                        <td className="py-3 text-right">
                          {canModify ? (
                            <div className="flex justify-end gap-1.5">
                              <Button size="sm" variant="outline" onClick={() => openCustomizeAccess(cred)}>
                                <ShieldCheck className="h-3.5 w-3.5" /> Access
                              </Button>
                              <Button
                                size="sm"
                                variant={cred.status === 'ACTIVE' ? 'danger' : 'secondary'}
                                onClick={() => onToggleCredStatus(cred)}
                              >
                                {cred.status === 'ACTIVE' ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                              </Button>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {tab === 'branches' ? (
        <Card>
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
      ) : null}

      {tab === 'roles' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((r) => (
            <Card key={r.id} className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">{r.name}</h3>
                <Badge tone="info">{r.permissions.length} perms</Badge>
              </div>
              <p className="text-xs text-slate-500">{r.description || r.code}</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {r.permissions.map((pk) => (
                  <span key={pk} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {pk}
                  </span>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      {tab === 'subscription' && canModify ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Subscription Plan &amp; Trial</h2>
                <p className="text-xs text-slate-500">
                  Manage this pharmacy&apos;s plan tier, billing state, and trial expiry. Changes are audited.
                </p>
              </div>
              <Badge tone="info">{org.planCode}</Badge>
            </div>

            {org.planLimits ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                <div className="mb-2 flex items-center justify-between font-medium">
                  <span>Current Usage vs {org.planLimits.label} Plan</span>
                  <span className="text-slate-500">
                    {org.planLimits.monthlyPriceInr !== null ? `₹${org.planLimits.monthlyPriceInr}/mo` : 'Custom pricing'}
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    Staff Logins: <span className="font-semibold">{org.employeeCount} / {org.planLimits.maxUsers ?? '∞'}</span>
                  </div>
                  <div>
                    Branches: <span className="font-semibold">{org.branchCount} / {org.planLimits.maxBranches ?? '∞'}</span>
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Badge tone={org.planLimits.ocrEnabled ? 'success' : 'neutral'}>
                    OCR: {org.planLimits.ocrEnabled ? 'Included' : 'Locked'}
                  </Badge>
                  <Badge tone={org.planLimits.aiAssistantEnabled ? 'success' : 'neutral'}>
                    AI: {org.planLimits.aiAssistantEnabled ? 'Included' : 'Locked'}
                  </Badge>
                  <Badge tone={org.planLimits.multiBranchEnabled ? 'success' : 'neutral'}>
                    Multi-Branch: {org.planLimits.multiBranchEnabled ? 'Included' : 'Locked'}
                  </Badge>
                  <Badge tone={org.planLimits.customOverridesEnabled ? 'success' : 'neutral'}>
                    Custom Overrides: {org.planLimits.customOverridesEnabled ? 'Included' : 'Locked'}
                  </Badge>
                </div>
              </div>
            ) : null}

            <form onSubmit={onUpdateSubscription} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Plan Tier</label>
                  <Select value={nextPlanCode} onChange={(e) => setNextPlanCode(e.target.value as 'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE')}>
                    <option value="STARTER">Starter (₹499/mo · 1 branch · 3 users)</option>
                    <option value="GROWTH">Growth (₹999/mo · 3 branches · 15 users)</option>
                    <option value="CHAIN">Chain (₹2,499/mo · 15 branches · Unlimited users)</option>
                    <option value="ENTERPRISE">Enterprise (Custom · Unlimited)</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Billing State</label>
                  <Select value={nextSubStatus} onChange={(e) => setNextSubStatus(e.target.value as 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED')}>
                    <option value="TRIALING">TRIALING</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PAST_DUE">PAST_DUE</option>
                    <option value="CANCELED">CANCELED</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Trial Ends At (optional)</label>
                <Input type="date" value={nextTrialEndsAt} onChange={(e) => setNextTrialEndsAt(e.target.value)} />
              </div>
              <Input
                required
                placeholder="Audit reason for plan/subscription change (min 3 chars)"
                value={subReason}
                onChange={(e) => setSubReason(e.target.value)}
              />
              <Button type="submit" disabled={savingSub}>
                {savingSub ? 'Saving...' : 'Save Subscription Plan'}
              </Button>
            </form>

            <p className="text-[11px] text-slate-500">
              Pilot mode: subscriptions are updated manually here (UPI / bank transfer). Automated Razorpay AutoPay webhooks will connect to this same organization record once Rushimuni Technologies is registered.
            </p>
          </Card>

          <Card className="space-y-3 self-start">
            <h2 className="text-base font-semibold">Organization Activation / Suspension</h2>
            <p className="text-xs text-slate-500">Suspending blocks all logins for this pharmacy immediately without deleting any data.</p>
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
        </div>
      ) : null}

      {/* Custom Per-Credential Permission Override Modal */}
      {editingCred ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => setEditingCred(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-bold">Customize Access — {editingCred.fullName}</h2>
                <p className="text-xs text-slate-500">{editingCred.email} · Overrides apply ONLY to this credential.</p>
              </div>
              <button type="button" onClick={() => setEditingCred(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[58vh] space-y-2 overflow-y-auto px-5 py-4">
              {permCatalog.map((p) => {
                const mode = overrideMap[p.key] ?? 'DEFAULT';
                return (
                  <div key={p.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-800">
                    <div>
                      <div className="font-mono font-semibold">{p.key}</div>
                      <div className="text-[11px] text-slate-500">{p.description}</div>
                    </div>
                    <Select
                      className="h-8 w-36 text-xs"
                      value={mode}
                      onChange={(e) =>
                        setOverrideMap((prev) => ({
                          ...prev,
                          [p.key]: e.target.value as 'DEFAULT' | 'GRANT' | 'DENY',
                        }))
                      }
                    >
                      <option value="DEFAULT">Role Default</option>
                      <option value="GRANT">GRANT (Allow)</option>
                      <option value="DENY">DENY (Block)</option>
                    </Select>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-slate-800">
              <Button variant="outline" size="sm" onClick={() => setEditingCred(null)}>Cancel</Button>
              <Button size="sm" disabled={savingOverrides} onClick={onSaveOverrides}>
                {savingOverrides ? 'Saving...' : 'Save Custom Access'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
