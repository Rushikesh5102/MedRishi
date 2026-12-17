'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface SupplierRow {
  id: string;
  name: string;
  gstin: string | null;
  drugLicenseNo: string | null;
  phone: string | null;
  stateCode: string;
  outstandingBalance: number;
}

export default function PharmacySuppliersPage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [gstin, setGstin] = useState('');
  const [drugLicenseNo, setDrugLicenseNo] = useState('');
  const [phone, setPhone] = useState('');
  const [stateCode, setStateCode] = useState('27');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<SupplierRow[]>('/app/suppliers', { token });
      setSuppliers(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load suppliers');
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
      await apiRequest('/app/suppliers', {
        method: 'POST',
        token,
        body: {
          name,
          ...(gstin.trim() ? { gstin: gstin.trim() } : {}),
          ...(drugLicenseNo.trim() ? { drugLicenseNo: drugLicenseNo.trim() } : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          stateCode,
        },
      });
      setShowCreate(false);
      setName('');
      setGstin('');
      setDrugLicenseNo('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create supplier');
    }
  };

  const payFull = async (sup: SupplierRow) => {
    if (!token || !activeBranchId || sup.outstandingBalance <= 0) return;
    try {
      await apiRequest(`/app/suppliers/${sup.id}/payments`, {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: { amount: sup.outstandingBalance, paymentMode: 'UPI', notes: 'Full settlement' },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Payment failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Suppliers & Distributors</h1>
          <p className="text-sm text-slate-500">Manage pharma wholesalers, GSTINs, drug licences, and payables.</p>
        </div>
        {hasPermission('purchase.create') ? (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" /> Add Supplier
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-3 md:grid-cols-3">
            <Input placeholder="Distributor / Supplier Name *" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="GSTIN (optional)" value={gstin} onChange={(e) => setGstin(e.target.value)} />
            <Input placeholder="Wholesale Drug Licence (20B/21B)" value={drugLicenseNo} onChange={(e) => setDrugLicenseNo(e.target.value)} />
            <Input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input placeholder="State Code (e.g. 27)" required value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Save Supplier</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        {loading ? (
          <LoadingState />
        ) : suppliers.length === 0 ? (
          <EmptyState title="No suppliers added" description="Add your pharmaceutical distributors to receive GRNs." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Supplier</th>
                  <th className="py-2 pr-4">GSTIN / Licence</th>
                  <th className="py-2 pr-4 text-right">Outstanding Payable</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {suppliers.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4 font-medium">{s.name}</td>
                    <td className="py-2.5 pr-4 text-xs font-mono">{s.gstin ?? '—'} · {s.drugLicenseNo ?? '—'}</td>
                    <td className="py-2.5 pr-4 text-right">
                      <Badge tone={s.outstandingBalance > 0 ? 'warning' : 'success'}>
                        ₹{s.outstandingBalance.toFixed(2)}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      {s.outstandingBalance > 0 && hasPermission('purchase.approve') ? (
                        <Button size="sm" variant="outline" onClick={() => payFull(s)}>Settle (UPI)</Button>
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
  );
}
