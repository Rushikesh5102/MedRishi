'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import type { OrganizationSummaryDto } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Select, TableSkeleton } from '@medrishi/ui';
import { ApiClientError, apiPagedRequest, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

export default function PlatformOrganizationsPage() {
  const { token, user } = usePlatformAuth();
  const [orgs, setOrgs] = useState<OrganizationSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create form state
  const [name, setName] = useState('');
  const [legalEntityName, setLegalEntityName] = useState('');
  const [slug, setSlug] = useState('');
  const [planCode, setPlanCode] = useState('GROWTH');
  const [branchCode, setBranchCode] = useState('HQ01');
  const [branchName, setBranchName] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [city, setCity] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [pincode, setPincode] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadOrgs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiPagedRequest<OrganizationSummaryDto[]>(
        `/platform/organizations?${qs.toString()}`,
        { token },
      );
      setOrgs(res.items);
      setTotal(res.pagination.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }, [token, search, statusFilter]);

  useEffect(() => {
    loadOrgs();
  }, [loadOrgs]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setFormError(null);
    try {
      await apiRequest('/platform/organizations', {
        method: 'POST',
        token,
        body: {
          name,
          legalEntityName,
          slug,
          planCode,
          initialBranch: {
            code: branchCode,
            name: branchName,
            stateCode,
            city,
            addressLine1,
            pincode,
          },
          ownerUser: {
            fullName: ownerName,
            email: ownerEmail,
            password: ownerPassword,
          },
        },
      });
      setShowCreate(false);
      setName('');
      setLegalEntityName('');
      setSlug('');
      setOwnerEmail('');
      setOwnerPassword('');
      await loadOrgs();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const extra = err.details?.map((d) => `${d.field}: ${d.message}`).join(' | ');
        setFormError(extra ? `${err.message} (${extra})` : err.message);
      } else {
        setFormError('Failed to provision organization');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const canProvision = user?.role === 'SUPER_ADMIN' || user?.role === 'PLATFORM_ENGINEER';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Pharmacy Organizations</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Provision tenants, inspect branch counts, and manage subscription status ({total} total).
          </p>
        </div>
        {canProvision ? (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" />
            {showCreate ? 'Close Form' : 'Provision Organization'}
          </Button>
        ) : null}
      </div>

      {showCreate ? (
        <Card>
          <h2 className="mb-4 text-base font-semibold">Provision New Pharmacy Organization</h2>
          {formError ? <div className="mb-4"><ErrorState message={formError} /></div> : null}
          <form onSubmit={onCreate} className="grid gap-4 md:grid-cols-3">
            <Input placeholder="Pharmacy Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input placeholder="Legal Entity Name" required value={legalEntityName} onChange={(e) => setLegalEntityName(e.target.value)} />
            <Input placeholder="Slug (e.g. lifeline-pharma)" required value={slug} onChange={(e) => setSlug(e.target.value)} />
            <Select value={planCode} onChange={(e) => setPlanCode(e.target.value)}>
              <option value="STARTER">STARTER</option>
              <option value="GROWTH">GROWTH</option>
              <option value="CHAIN">CHAIN</option>
              <option value="ENTERPRISE">ENTERPRISE</option>
            </Select>
            <Input placeholder="Initial Branch Code (e.g. HQ01)" required value={branchCode} onChange={(e) => setBranchCode(e.target.value)} />
            <Input placeholder="Initial Branch Name" required value={branchName} onChange={(e) => setBranchName(e.target.value)} />
            <Input placeholder="State Code (e.g. 27)" required value={stateCode} onChange={(e) => setStateCode(e.target.value)} />
            <Input placeholder="City" required value={city} onChange={(e) => setCity(e.target.value)} />
            <Input placeholder="Pincode (6 digits)" required value={pincode} onChange={(e) => setPincode(e.target.value)} />
            <Input placeholder="Address Line 1" required value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} className="md:col-span-3" />
            <Input placeholder="Owner Full Name" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} />
            <Input type="email" placeholder="Owner Email" required value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} />
            <Input type="password" placeholder="Owner Password (10+ chars, Aa1)" required value={ownerPassword} onChange={(e) => setOwnerPassword(e.target.value)} />
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Provisioning...' : 'Provision Tenant & Seed Roles'}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card className="p-4">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder="Search organization name or slug..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select className="w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="TRIAL">TRIAL</option>
            <option value="SUSPENDED">SUSPENDED</option>
          </Select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadOrgs} />
        ) : orgs.length === 0 ? (
          <EmptyState title="No organizations match your filters" description="Provision a pharmacy organization or clear filters." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Organization</th>
                  <th className="py-2.5 pr-4">Plan</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Branches</th>
                  <th className="py-2.5 pr-4">Staff</th>
                  <th className="py-2.5 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orgs.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{o.name}</div>
                      <div className="text-xs text-slate-500">{o.slug}</div>
                    </td>
                    <td className="py-3 pr-4"><Badge>{o.planCode}</Badge></td>
                    <td className="py-3 pr-4">
                      <Badge tone={o.status === 'ACTIVE' ? 'success' : o.status === 'TRIAL' ? 'warning' : 'danger'}>
                        {o.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">{o.branchCount}</td>
                    <td className="py-3 pr-4">{o.employeeCount}</td>
                    <td className="py-3 text-right">
                      <Link
                        href={`/platform/organizations/${o.id}`}
                        className="text-xs font-semibold text-teal-600 hover:underline"
                      >
                        Manage →
                      </Link>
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
