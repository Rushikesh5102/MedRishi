'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { PermissionKey } from '@medrishi/types';
import { Badge, Button, Card, ErrorState, Input, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface RolesResponse {
  permissionCatalog: Array<{ key: PermissionKey; module: string; description: string }>;
  roles: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    isSystem: boolean;
    permissions: PermissionKey[];
  }>;
}

export default function PharmacyRolesPage() {
  const { token } = useTenantAuth();
  const [data, setData] = useState<RolesResponse | null>(null);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPerms, setDraftPerms] = useState<PermissionKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newRoleName, setNewRoleName] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<RolesResponse>('/app/roles', { token });
      setData(res);
      const active = res.roles.find((r) => r.id === selectedRoleId) ?? res.roles[0];
      if (active) {
        setSelectedRoleId(active.id);
        setDraftPerms(active.permissions);
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load roles');
    } finally {
      setLoading(false);
    }
  }, [token, selectedRoleId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedRole = data?.roles.find((r) => r.id === selectedRoleId);

  const onSavePermissions = async () => {
    if (!token || !selectedRole) return;
    setSaving(true);
    setError(null);
    try {
      await apiRequest(`/app/roles/${selectedRole.id}/permissions`, {
        method: 'PATCH',
        token,
        body: { permissions: draftPerms },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to update permissions');
    } finally {
      setSaving(false);
    }
  };

  const onCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newRoleName.trim()) return;
    setError(null);
    try {
      const created = await apiRequest<{ id: string }>('/app/roles', {
        method: 'POST',
        token,
        body: { name: newRoleName.trim(), permissions: ['medicine.view', 'inventory.view'] },
      });
      setNewRoleName('');
      setSelectedRoleId(created.id);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create custom role');
    }
  };

  if (loading) return <LoadingState />;
  if (error && !data) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Roles & Granular Permissions</h1>
        <p className="text-sm text-slate-500">
          Configure permission sets per role or add custom organization roles.
        </p>
      </div>

      {error ? <ErrorState message={error} /> : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="space-y-4">
          <h2 className="text-base font-semibold">Roles ({data.roles.length})</h2>
          <div className="space-y-1.5">
            {data.roles.map((role) => (
              <button
                key={role.id}
                type="button"
                onClick={() => {
                  setSelectedRoleId(role.id);
                  setDraftPerms(role.permissions);
                }}
                className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition cursor-pointer ${
                  role.id === selectedRoleId
                    ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                }`}
              >
                <div>
                  <div className="font-medium">{role.name}</div>
                  <div className="text-xs text-slate-500">{role.permissions.length} permissions</div>
                </div>
                <Badge tone={role.isSystem ? 'neutral' : 'info'}>{role.isSystem ? 'System' : 'Custom'}</Badge>
              </button>
            ))}
          </div>

          <form onSubmit={onCreateRole} className="border-t border-slate-200 pt-4 dark:border-slate-800 space-y-2">
            <div className="text-xs font-medium text-slate-500">Create Custom Role</div>
            <div className="flex gap-2">
              <Input
                placeholder="e.g. Senior Dispenser"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
              />
              <Button type="submit" size="sm">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          {selectedRole ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">{selectedRole.name}</h2>
                  <p className="text-xs text-slate-500">{selectedRole.description}</p>
                </div>
                <Button
                  onClick={onSavePermissions}
                  disabled={saving || selectedRole.code === 'OWNER'}
                >
                  {selectedRole.code === 'OWNER'
                    ? 'OWNER Locked'
                    : saving
                      ? 'Saving...'
                      : 'Save Permissions'}
                </Button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {data.permissionCatalog.map((perm) => {
                  const checked = draftPerms.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-800"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        disabled={selectedRole.code === 'OWNER'}
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setDraftPerms((prev) => [...prev, perm.key]);
                          } else {
                            setDraftPerms((prev) => prev.filter((p) => p !== perm.key));
                          }
                        }}
                      />
                      <div>
                        <div className="font-mono text-xs font-semibold">{perm.key}</div>
                        <div className="text-xs text-slate-500">{perm.description}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
