'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, ShieldCheck } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, Select, TableSkeleton } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface PlatformUserItem {
  id: string;
  email: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'PLATFORM_ENGINEER' | 'CATALOG_CURATOR' | 'SUPPORT_AUDITED';
  status: 'ACTIVE' | 'SUSPENDED';
  mfaEnabled: boolean;
  lastLoginAt: string | null;
}

const ROLE_PERSPECTIVES = [
  { role: 'SUPER_ADMIN', desc: 'Full control over organizations, credentials, custom overrides, operators & audits.' },
  { role: 'PLATFORM_ENGINEER', desc: 'Provision orgs, manage tenant credentials & permissions, view health & audits.' },
  { role: 'CATALOG_CURATOR', desc: 'Review & approve global medicine catalogue entries (zero tenant access).' },
  { role: 'SUPPORT_AUDITED', desc: 'Read-only metadata & audit visibility (zero credential mutation).' },
];

export default function PlatformUsersPage() {
  const { token, user } = usePlatformAuth();
  const [users, setUsers] = useState<PlatformUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('PLATFORM_ENGINEER');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PlatformUserItem[]>('/platform/users', { token });
      setUsers(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load platform operators');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    setMsg(null);
    try {
      await apiRequest('/platform/users', {
        method: 'POST',
        token,
        body: { fullName, email, password, role },
      });
      setShowCreate(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setMsg('Platform operator created.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create operator');
    }
  };

  const onUpdate = async (id: string, patch: { role?: string; status?: string }) => {
    if (!token) return;
    setError(null);
    setMsg(null);
    try {
      await apiRequest(`/platform/users/${id}/role-status`, {
        method: 'PATCH',
        token,
        body: patch,
      });
      setMsg('Operator access updated and audited.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update operator');
    }
  };

  if (user?.role !== 'SUPER_ADMIN') {
    return <ErrorState message="SUPER_ADMIN role required to view or manage platform operators." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Platform Operators &amp; Role Perspectives</h1>
          <p className="text-sm text-slate-500">Strictly separated from tenant pharmacy accounts. Every change is audited.</p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" /> Add Operator
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {ROLE_PERSPECTIVES.map((rp) => (
          <Card key={rp.role} className="space-y-1.5 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
              <ShieldCheck className="h-3.5 w-3.5" /> {rp.role}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">{rp.desc}</p>
          </Card>
        ))}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {msg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {msg}
        </div>
      ) : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-4">
            <Input placeholder="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input type="email" placeholder="Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input type="password" placeholder="Password (12+ chars)" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} />
            <Select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="PLATFORM_ENGINEER">PLATFORM_ENGINEER</option>
              <option value="CATALOG_CURATOR">CATALOG_CURATOR</option>
              <option value="SUPPORT_AUDITED">SUPPORT_AUDITED</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
            </Select>
            <div className="md:col-span-4 flex justify-end">
              <Button type="submit">Create Operator</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        {loading ? (
          <TableSkeleton rows={4} cols={5} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Operator</th>
                  <th className="py-2 pr-4">Role Perspective</th>
                  <th className="py-2 pr-4">MFA</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium">{u.fullName}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Select
                        className="h-8 w-48 text-xs"
                        value={u.role}
                        onChange={(e) => onUpdate(u.id, { role: e.target.value })}
                      >
                        <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        <option value="PLATFORM_ENGINEER">PLATFORM_ENGINEER</option>
                        <option value="CATALOG_CURATOR">CATALOG_CURATOR</option>
                        <option value="SUPPORT_AUDITED">SUPPORT_AUDITED</option>
                      </Select>
                    </td>
                    <td className="py-2.5 pr-4 text-xs">{u.mfaEnabled ? 'Enabled' : 'Pending'}</td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'}>{u.status}</Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      {u.id !== user.sub ? (
                        <Button
                          size="sm"
                          variant={u.status === 'ACTIVE' ? 'danger' : 'secondary'}
                          onClick={() => onUpdate(u.id, { status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                        >
                          {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">You</span>
                      )}
                    </td>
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
