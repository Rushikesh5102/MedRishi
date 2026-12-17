'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface CustomerRow {
  id: string;
  fullName: string;
  phoneMasked: string;
  address: string | null;
  allergies: string[];
  dpdpTransactionalConsent: boolean;
  dpdpMarketingConsent: boolean;
  consentNoticeVersion: string;
}

export default function PharmacyCustomersPage() {
  const { token, hasPermission } = useTenantAuth();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<CustomerRow[]>('/app/customers', { token });
      setCustomers(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load customers');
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
      await apiRequest('/app/customers', {
        method: 'POST',
        token,
        body: {
          fullName,
          phone,
          ...(address.trim() ? { address: address.trim() } : {}),
          dpdpTransactionalConsent: true,
          dpdpMarketingConsent: marketingConsent,
        },
      });
      setShowCreate(false);
      setFullName('');
      setPhone('');
      setAddress('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create customer');
    }
  };

  const toggleMarketingConsent = async (c: CustomerRow) => {
    if (!token) return;
    try {
      await apiRequest(`/app/customers/${c.id}/consent`, {
        method: 'PATCH',
        token,
        body: {
          dpdpTransactionalConsent: c.dpdpTransactionalConsent,
          dpdpMarketingConsent: !c.dpdpMarketingConsent,
        },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Consent update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Customers & DPDP Consent</h1>
          <p className="text-sm text-slate-500">Encrypted patient contact details with granular DPDP Act consent flags.</p>
        </div>
        {hasPermission('sales.create') ? (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" /> Add Customer
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-3 md:grid-cols-3">
            <Input placeholder="Full Name *" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input placeholder="10-digit Mobile *" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input placeholder="Address (optional)" value={address} onChange={(e) => setAddress(e.target.value)} />
            <label className="md:col-span-3 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={marketingConsent} onChange={(e) => setMarketingConsent(e.target.checked)} />
              Customer explicitly opted in to DPDP Refill Reminders & Marketing messages (separate from transactional billing)
            </label>
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Save Customer</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        {loading ? (
          <LoadingState />
        ) : customers.length === 0 ? (
          <EmptyState title="No customers recorded" description="Add customers for prescription tracking and consent-gated reminders." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Mobile (Masked)</th>
                  <th className="py-2 pr-4">DPDP Transactional</th>
                  <th className="py-2 pr-4">DPDP Marketing</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-medium">{c.fullName}</td>
                    <td className="py-2.5 pr-4 font-mono text-xs">{c.phoneMasked}</td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={c.dpdpTransactionalConsent ? 'success' : 'neutral'}>
                        {c.dpdpTransactionalConsent ? 'Consented' : 'Withdrawn'}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={c.dpdpMarketingConsent ? 'info' : 'neutral'}>
                        {c.dpdpMarketingConsent ? 'Opted-In' : 'Opted-Out'}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <Button size="sm" variant="outline" onClick={() => toggleMarketingConsent(c)}>
                        Toggle Marketing Opt-In
                      </Button>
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
