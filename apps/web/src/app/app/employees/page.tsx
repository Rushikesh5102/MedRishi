'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface EmployeeItem {
  id: string;
  email: string;
  fullName: string;
  status: 'ACTIVE' | 'INACTIVE' | 'LOCKED';
  branchAccessScope: string;
  pharmacistRegNo: string | null;
  roles: Array<{ roleName: string; branchCode: string | null }>;
}

interface RoleItem {
  id: string;
  name: string;
  code: string;
}

export default function PharmacyEmployeesPage() {
  const { token, profile } = useTenantAuth();
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [scope, setScope] = useState<'ALL_BRANCHES' | 'ASSIGNED_BRANCHES'>('ASSIGNED_BRANCHES');
  const [selectedBranchIds, setSelectedBranchIds] = useState<string[]>([]);
  const [pharmacistRegNo, setPharmacistRegNo] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [empRes, roleRes] = await Promise.all([
        apiRequest<EmployeeItem[]>('/app/employees', { token }),
        apiRequest<{ roles: RoleItem[] }>('/app/roles', { token }).catch(() => ({ roles: [] })),
      ]);
      setEmployees(empRes);
      setRoles(roleRes.roles);
      if (roleRes.roles[0] && !roleId) setRoleId(roleRes.roles[0].id);
      if (profile?.branches[0] && selectedBranchIds.length === 0) {
        setSelectedBranchIds([profile.branches[0].id]);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [token, profile, roleId, selectedBranchIds.length]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await apiRequest('/app/employees', {
        method: 'POST',
        token,
        body: {
          fullName,
          email,
          password,
          roleId,
          branchAccessScope: scope,
          branchIds: scope === 'ASSIGNED_BRANCHES' ? selectedBranchIds : [],
          ...(pharmacistRegNo.trim() ? { pharmacistRegNo: pharmacistRegNo.trim() } : {}),
        },
      });
      setShowCreate(false);
      setFullName('');
      setEmail('');
      setPassword('');
      setPharmacistRegNo('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create employee');
    }
  };

  const toggleStatus = async (emp: EmployeeItem) => {
    if (!token) return;
    try {
      await apiRequest(`/app/employees/${emp.id}/status`, {
        method: 'PATCH',
        token,
        body: { status: emp.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Employees</h1>
          <p className="text-sm text-slate-500">Manage pharmacy staff, branch assignments, and pharmacist credentials.</p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" /> Add Employee
        </Button>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-3">
            <Input placeholder="Full Name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input type="email" placeholder="Work Email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input type="password" placeholder="Password (10+ chars)" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <Select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{r.name} ({r.code})</option>
              ))}
            </Select>
            <Select value={scope} onChange={(e) => setScope(e.target.value as 'ALL_BRANCHES' | 'ASSIGNED_BRANCHES')}>
              <option value="ASSIGNED_BRANCHES">Assigned Branches Only</option>
              <option value="ALL_BRANCHES">All Organization Branches</option>
            </Select>
            <Input placeholder="Pharmacist Council Reg No. (optional)" value={pharmacistRegNo} onChange={(e) => setPharmacistRegNo(e.target.value)} />

            {scope === 'ASSIGNED_BRANCHES' ? (
              <div className="md:col-span-3">
                <div className="mb-1.5 text-xs font-medium text-slate-600">Select Permitted Branches</div>
                <div className="flex flex-wrap gap-3">
                  {profile?.branches.map((b) => {
                    const checked = selectedBranchIds.includes(b.id);
                    return (
                      <label key={b.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedBranchIds((prev) => [...prev, b.id]);
                            } else {
                              setSelectedBranchIds((prev) => prev.filter((id) => id !== b.id));
                            }
                          }}
                        />
                        {b.code} — {b.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="md:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Create Employee</Button>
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
                  <th className="py-2 pr-4">Employee</th>
                  <th className="py-2 pr-4">Roles / Branches</th>
                  <th className="py-2 pr-4">Reg No.</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {employees.map((emp) => (
                  <tr key={emp.id}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium">{emp.fullName}</div>
                      <div className="text-xs text-slate-500">{emp.email}</div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {emp.roles.map((r, i) => (
                          <Badge key={i} tone="info">
                            {r.roleName}{r.branchCode ? ` @ ${r.branchCode}` : ' (All)'}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs">{emp.pharmacistRegNo ?? '—'}</td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={emp.status === 'ACTIVE' ? 'success' : 'danger'}>{emp.status}</Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      {emp.id !== profile?.userId ? (
                        <Button size="sm" variant="outline" onClick={() => toggleStatus(emp)}>
                          {emp.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400">Current User</span>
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
