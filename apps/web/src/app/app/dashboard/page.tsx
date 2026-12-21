'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CreditCard, Package, ShoppingCart } from 'lucide-react';
import { Badge, Card, DashboardSkeleton, ErrorState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface TenantDashboardDto {
  organization: {
    id: string;
    name: string;
    legalEntityName: string;
    slug: string;
    status: string;
    planCode: string;
    gstAatoTier: string;
  };
  activeBranchId: string | null;
  counts: {
    branches: number;
    employees: number;
    roles: number;
    medicines: number;
  };
  kpis: {
    todaySales: number;
    todayTransactionCount?: number;
    todayEstimatedGrossProfit: number;
    monthlySales: number;
    monthlyTransactionCount?: number;
    monthlyEstimatedGrossProfit: number;
    monthlyPurchasesTotal?: number;
    inventoryCostValuation: number;
    inventoryMrpValuation: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiringSoonCount: number;
    expiredStockCount: number;
    supplierPayables: number;
    customerReceivables: number;
  };
  pendingApprovals?: {
    pendingDocumentJobs: number;
    pendingPrescriptions: number;
    reconcileRequiredInvoices: number;
  };
  fastMovingMedicines?: Array<{
    tenantMedicineId: string;
    brandName: string;
    unitsSold: number;
    revenue: number;
  }>;
  recentTransactions: Array<{
    id: string;
    invoiceNumber: string;
    grandTotal: number;
    syncStatus: string;
    billedAt: string;
  }>;
  branchComparison: Array<{
    branchId: string;
    code: string;
    name: string;
    monthlySales: number;
  }>;
}

export default function PharmacyDashboardPage() {
  const { token, activeBranchId } = useTenantAuth();
  const [data, setData] = useState<TenantDashboardDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<TenantDashboardDto>('/app/dashboard', {
        token,
        branchId: activeBranchId,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <DashboardSkeleton />;
  if (error || !data) return <ErrorState message={error ?? 'No dashboard data'} onRetry={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{data.organization.name}</h1>
          <p className="text-sm text-slate-500">
            {data.organization.legalEntityName} · Plan: {data.organization.planCode} · GST Tier: {data.organization.gstAatoTier}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/app/pos" className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-700">
            <CreditCard className="h-3.5 w-3.5" /> Open POS
          </Link>
          <Link href="/app/purchases" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <ShoppingCart className="h-3.5 w-3.5" /> Receive GRN
          </Link>
          <Link href="/app/inventory" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <Package className="h-3.5 w-3.5" /> Stock & Expiry
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <div className="text-xs font-medium text-slate-500">Today&apos;s Sales</div>
          <div className="mt-1.5 text-2xl font-bold">₹{data.kpis.todaySales.toFixed(2)}</div>
          <div className="mt-1 text-xs text-emerald-600">
            {data.kpis.todayTransactionCount ?? 0} bills · Est. Profit: ₹{data.kpis.todayEstimatedGrossProfit.toFixed(2)}
          </div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Monthly Sales / Purchases</div>
          <div className="mt-1.5 text-2xl font-bold">₹{data.kpis.monthlySales.toFixed(2)}</div>
          <div className="mt-1 text-xs text-slate-500">
            Purchases: ₹{(data.kpis.monthlyPurchasesTotal ?? 0).toFixed(2)} · {data.kpis.monthlyTransactionCount ?? 0} bills
          </div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Inventory Valuation (Cost)</div>
          <div className="mt-1.5 text-2xl font-bold">₹{data.kpis.inventoryCostValuation.toFixed(2)}</div>
          <div className="mt-1 text-xs text-slate-500">MRP Value: ₹{data.kpis.inventoryMrpValuation.toFixed(2)}</div>
        </Card>
        <Card>
          <div className="text-xs font-medium text-slate-500">Payables / Receivables</div>
          <div className="mt-1.5 text-lg font-bold">
            ₹{data.kpis.supplierPayables.toFixed(0)} / ₹{data.kpis.customerReceivables.toFixed(0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">{data.counts.medicines} active medicines</div>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/app/inventory">
          <Card className="flex items-center justify-between transition hover:border-teal-400">
            <span className="text-xs font-medium text-slate-500">Low Stock Items</span>
            <Badge tone={data.kpis.lowStockCount > 0 ? 'warning' : 'success'}>{data.kpis.lowStockCount}</Badge>
          </Card>
        </Link>
        <Link href="/app/inventory">
          <Card className="flex items-center justify-between transition hover:border-teal-400">
            <span className="text-xs font-medium text-slate-500">Out of Stock</span>
            <Badge tone={data.kpis.outOfStockCount > 0 ? 'danger' : 'success'}>{data.kpis.outOfStockCount}</Badge>
          </Card>
        </Link>
        <Link href="/app/inventory">
          <Card className="flex items-center justify-between transition hover:border-teal-400">
            <span className="text-xs font-medium text-slate-500">Expiring ≤ 60 Days</span>
            <Badge tone={data.kpis.expiringSoonCount > 0 ? 'warning' : 'success'}>{data.kpis.expiringSoonCount}</Badge>
          </Card>
        </Link>
        <Link href="/app/inventory">
          <Card className="flex items-center justify-between transition hover:border-teal-400">
            <span className="text-xs font-medium text-slate-500">Expired Batches</span>
            <Badge tone={data.kpis.expiredStockCount > 0 ? 'danger' : 'success'}>{data.kpis.expiredStockCount}</Badge>
          </Card>
        </Link>
      </div>

      {data.pendingApprovals ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Link href="/app/documents">
            <Card className="flex items-center justify-between transition hover:border-teal-400">
              <span className="text-xs font-medium text-slate-500">Pending OCR GRN Drafts</span>
              <Badge tone={data.pendingApprovals.pendingDocumentJobs > 0 ? 'warning' : 'success'}>
                {data.pendingApprovals.pendingDocumentJobs}
              </Badge>
            </Card>
          </Link>
          <Link href="/app/prescriptions">
            <Card className="flex items-center justify-between transition hover:border-teal-400">
              <span className="text-xs font-medium text-slate-500">Prescriptions Awaiting Pharmacist</span>
              <Badge tone={data.pendingApprovals.pendingPrescriptions > 0 ? 'warning' : 'success'}>
                {data.pendingApprovals.pendingPrescriptions}
              </Badge>
            </Card>
          </Link>
          <Link href="/app/pos">
            <Card className="flex items-center justify-between transition hover:border-teal-400">
              <span className="text-xs font-medium text-slate-500">Offline Sync Reconciliation</span>
              <Badge tone={data.pendingApprovals.reconcileRequiredInvoices > 0 ? 'danger' : 'success'}>
                {data.pendingApprovals.reconcileRequiredInvoices}
              </Badge>
            </Card>
          </Link>
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-3">
        <Card>
          <h2 className="mb-3 text-base font-semibold">Recent POS Transactions</h2>
          {data.recentTransactions.length === 0 ? (
            <p className="text-xs text-slate-500">No invoices billed yet in this branch.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {data.recentTransactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <div>
                    <div className="font-mono text-xs font-semibold">{t.invoiceNumber}</div>
                    <div className="text-[11px] text-slate-500">{new Date(t.billedAt).toLocaleString()}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={t.syncStatus === 'RECONCILE_REQUIRED' ? 'warning' : 'info'}>{t.syncStatus}</Badge>
                    <span className="font-semibold">₹{t.grandTotal.toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold">Fast-Moving Medicines (This Month)</h2>
          {!data.fastMovingMedicines || data.fastMovingMedicines.length === 0 ? (
            <p className="text-xs text-slate-500">No sales recorded this month yet.</p>
          ) : (
            <div className="space-y-2 text-sm">
              {data.fastMovingMedicines.map((m) => (
                <div key={m.tenantMedicineId} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-semibold">{m.brandName}</div>
                    <div className="text-[11px] text-slate-500">{m.unitsSold} units sold</div>
                  </div>
                  <span className="font-semibold">₹{m.revenue.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold">Branch Monthly Sales Comparison</h2>
          <div className="space-y-2 text-sm">
            {data.branchComparison.map((b) => (
              <div key={b.branchId} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                <div>
                  <span className="font-mono text-xs text-slate-500">{b.code}</span>{' '}
                  <span className="font-medium">{b.name}</span>
                </div>
                <span className="font-semibold">₹{b.monthlySales.toFixed(2)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
