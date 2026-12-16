'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface PlatformUserItem {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
}

export default function PlatformUsersPage() {
  const { token, user } = usePlatformAuth();
  const [users, setUsers] = useState<PlatformUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create operator');
    }
  };

  if (user?.role !== 'SUPER_ADMIN') {
    return <ErrorState message="SUPER_ADMIN role required to view or manage platform operators." />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Platform Operators</h1>
          <p className="text-sm text-slate-500">Strictly separated from tenant pharmacy user accounts.</p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" /> Add Operator
        </Button>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-4">
            <Input placeholder="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input type="email" placeholder="Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input type="password" placeholder="Password (12+ chars)" required value={password} onChange={(e) => setPassword(e.target.value)} />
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
          <LoadingState />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">MFA</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-4 font-medium">{u.fullName}</td>
                    <td className="py-2.5 pr-4">{u.email}</td>
                    <td className="py-2.5 pr-4"><Badge tone="info">{u.role}</Badge></td>
                    <td className="py-2.5 pr-4">{u.mfaEnabled ? 'Enabled' : 'Pending'}</td>
                    <td className="py-2.5"><Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'}>{u.status}</Badge></td>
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
