'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface BranchItem {
  id: string;
  code: string;
  name: string;
  gstin: string | null;
  stateCode: string;
  city: string;
  addressLine1: string;
  pincode: string;
  isActive: boolean;
  licenses?: Array<{ id: string; formType: string; licenseNumber: string; validUntil: string }>;
}

export default function PharmacyBranchesPage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [city, setCity] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [pincode, setPincode] = useState('');

  // Drug licence form for active branch
  const [licFormType, setLicFormType] = useState('FORM_20F');
  const [licNumber, setLicNumber] = useState('');
  const [licValidFrom, setLicValidFrom] = useState('2025-01-01');
  const [licValidUntil, setLicValidUntil] = useState('2030-12-31');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<BranchItem[]>('/app/branches', { token });
      setBranches(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load branches');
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
      await apiRequest('/app/branches', {
        method: 'POST',
        token,
        body: {
          code,
          name,
          ...(gstin.trim() ? { gstin: gstin.trim() } : {}),
          stateCode,
          city,
          addressLine1,
          pincode,
        },
      });
      setShowCreate(false);
      setCode('');
      setName('');
      setGstin('');
      setCity('');
      setAddressLine1('');
      setPincode('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create branch');
    }
  };

  const onAddLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      await apiRequest(`/app/branches/${activeBranchId}/licenses`, {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          formType: licFormType,
          licenseNumber: licNumber,
          validFrom: licValidFrom,
          validUntil: licValidUntil,
        },
      });
      setLicNumber('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to add drug licence');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Branches & Drug Licences</h1>
          <p className="text-sm text-slate-500">Manage branches and statutory Form 20/21/20F/NDPS drug licences.</p>
        </div>
        {hasPermission('branches.manage') ? (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" /> Add Branch
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-3">
            <Input placeholder="Branch Code (e.g. BR02)" required value={code} onChange={(e) => setCode(e.target.value)} />
            <Input placeholder="Branch Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <Input placeholder="State Code (2 digits)" required value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
            <Input placeholder="City" required value={city} onChange={(e) => setCity(e.target.value)} />
            <Input placeholder="Pincode (6 digits)" required value={pincode} onChange={(e) => setPincode(e.target.value)} />
            <Input placeholder="Address Line 1" required value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} className="md:col-span-3" />
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Create Branch</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {hasPermission('branches.manage') && activeBranchId ? (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Add Drug Licence to Active Branch</h2>
          <form onSubmit={onAddLicense} className="grid gap-3 md:grid-cols-5">
            <Select value={licFormType} onChange={(e) => setLicFormType(e.target.value)}>
              <option value="FORM_20">Form 20 (Retail General)</option>
              <option value="FORM_21">Form 21 (Sch C/C1)</option>
              <option value="FORM_20F">Form 20F (Schedule X)</option>
              <option value="FORM_20B">Form 20B (Wholesale)</option>
              <option value="FORM_21B">Form 21B (Wholesale C/C1)</option>
              <option value="NDPS">NDPS Licence</option>
            </Select>
            <Input placeholder="Licence Number *" required value={licNumber} onChange={(e) => setLicNumber(e.target.value)} />
            <Input type="date" required value={licValidFrom} onChange={(e) => setLicValidFrom(e.target.value)} />
            <Input type="date" required value={licValidUntil} onChange={(e) => setLicValidUntil(e.target.value)} />
            <Button type="submit" size="sm">Add Licence</Button>
          </form>
        </Card>
      ) : null}

      <Card>
        {loading ? (
          <LoadingState />
        ) : branches.length === 0 ? (
          <EmptyState title="No branches accessible" description="Contact your organization administrator." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Code</th>
                  <th className="py-2 pr-4">Branch</th>
                  <th className="py-2 pr-4">Location</th>
                  <th className="py-2 pr-4">Drug Licences</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2.5 pr-4 font-mono text-xs">{b.code}</td>
                    <td className="py-2.5 pr-4 font-medium">{b.name}</td>
                    <td className="py-2.5 pr-4 text-xs">{b.city}, State {b.stateCode} - {b.pincode}</td>
                    <td className="py-2.5 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {(b.licenses ?? []).map((l) => (
                          <Badge key={l.id} tone="info">{l.formType}: {l.licenseNumber}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="py-2.5"><Badge tone={b.isActive ? 'success' : 'neutral'}>{b.isActive ? 'Active' : 'Inactive'}</Badge></td>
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
