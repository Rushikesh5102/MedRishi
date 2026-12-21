'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface BatchRow {
  id: string;
  batchNumber: string;
  expiryDate: string;
  mrp: number;
  purchaseRate: number;
  currentQtyUnits: number;
  isQuarantined: boolean;
  medicine: { brandName: string; genericComposition: string; localSku: string; scheduleClass: string };
}

interface MovementRow {
  id: string;
  movementType: string;
  qtyDeltaUnits: number;
  balanceAfterUnits: number;
  unitCost: number;
  referenceType: string;
  reasonCode: string | null;
  createdAt: string;
  batch: { batchNumber: string; medicine: { brandName: string; localSku: string } };
}

interface TransferRow {
  id: string;
  transferNumber: string;
  status: 'DISPATCHED' | 'RECEIVED';
  fromBranchId: string;
  toBranchId: string;
  fromBranch: { code: string; name: string };
  toBranch: { code: string; name: string };
  dispatchedAt: string;
  items: Array<{ batchNumber: string; qtyUnits: number }>;
}

export default function PharmacyInventoryPage() {
  const { token, activeBranchId, profile, hasPermission } = useTenantAuth();
  const [tab, setTab] = useState<'batches' | 'count' | 'movements' | 'transfers'>('batches');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [countNote, setCountNote] = useState('Physical stock count reconciliation');
  const [postingCount, setPostingCount] = useState(false);
  const [batchFilter, setBatchFilter] = useState<'all' | 'expiring' | 'expired'>('all');
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Stock adjustment form
  const [adjustBatchId, setAdjustBatchId] = useState('');
  const [adjustType, setAdjustType] = useState<'ADJUSTMENT_AUDIT' | 'ADJUSTMENT_DAMAGE' | 'ADJUSTMENT_EXPIRED'>('ADJUSTMENT_AUDIT');
  const [adjustDelta, setAdjustDelta] = useState('');
  const [adjustReason, setAdjustReason] = useState('');

  // Transfer form
  const [toBranchId, setToBranchId] = useState('');
  const [transferBatchId, setTransferBatchId] = useState('');
  const [transferQty, setTransferQty] = useState('');

  const load = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const qs = batchFilter === 'all' ? '' : `?filter=${batchFilter}`;
      const [bRes, mRes, tRes] = await Promise.all([
        apiRequest<BatchRow[]>(`/app/inventory/batches${qs}`, { token, branchId: activeBranchId }),
        apiRequest<MovementRow[]>('/app/inventory/movements', { token, branchId: activeBranchId }),
        apiRequest<TransferRow[]>('/app/inventory/transfers', { token, branchId: activeBranchId }),
      ]);
      setBatches(bRes);
      setMovements(mRes);
      setTransfers(tRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId, batchFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const onAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId || !adjustBatchId) return;
    setError(null);
    try {
      await apiRequest('/app/inventory/adjustments', {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          batchId: adjustBatchId,
          adjustmentType: adjustType,
          qtyDeltaUnits: Number(adjustDelta),
          reasonCode: adjustReason,
        },
      });
      setAdjustBatchId('');
      setAdjustDelta('');
      setAdjustReason('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Adjustment failed');
    }
  };

  const onTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId || !toBranchId || !transferBatchId) return;
    setError(null);
    try {
      await apiRequest('/app/inventory/transfers', {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          toBranchId,
          items: [{ batchId: transferBatchId, qtyUnits: Number(transferQty) }],
        },
      });
      setTransferBatchId('');
      setTransferQty('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Transfer failed');
    }
  };

  const onReceiveTransfer = async (id: string) => {
    if (!token || !activeBranchId) return;
    try {
      await apiRequest(`/app/inventory/transfers/${id}/receive`, {
        method: 'POST',
        token,
        branchId: activeBranchId,
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to receive transfer');
    }
  };

  const otherBranches = (profile?.branches ?? []).filter((b) => b.id !== activeBranchId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Inventory, Batches & Movement Ledger</h1>
          <p className="text-sm text-slate-500">FEFO-sorted batch stock with append-only movement history.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={batches.length === 0}
            onClick={() => {
              const csv =
                'SKU,Brand,Composition,Batch,Expiry,QtyUnits,PurchaseRate,MRP,Quarantined\n' +
                batches
                  .map((b) =>
                    [
                      b.medicine.localSku,
                      `"${b.medicine.brandName}"`,
                      `"${b.medicine.genericComposition}"`,
                      b.batchNumber,
                      b.expiryDate.slice(0, 10),
                      b.currentQtyUnits,
                      b.purchaseRate.toFixed(2),
                      b.mrp.toFixed(2),
                      b.isQuarantined ? 'YES' : 'NO',
                    ].join(','),
                  )
                  .join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `medrishi-inventory-${batchFilter}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
          <Button size="sm" variant={tab === 'batches' ? 'primary' : 'outline'} onClick={() => setTab('batches')}>Batches</Button>
          <Button size="sm" variant={tab === 'count' ? 'primary' : 'outline'} onClick={() => setTab('count')}>Stock Count</Button>
          <Button size="sm" variant={tab === 'movements' ? 'primary' : 'outline'} onClick={() => setTab('movements')}>Movement Ledger</Button>
          <Button size="sm" variant={tab === 'transfers' ? 'primary' : 'outline'} onClick={() => setTab('transfers')}>Branch Transfers</Button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {tab === 'count' ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Physical Stock Count &amp; Variance Posting</h2>
              <p className="text-xs text-slate-500">Enter physically counted units; only batches with variance post immutable ADJUSTMENT_AUDIT ledger movements.</p>
            </div>
            <div className="flex gap-2">
              <Input className="w-64" value={countNote} onChange={(e) => setCountNote(e.target.value)} placeholder="Count explanation / ref" />
              {hasPermission('inventory.adjust') ? (
                <Button
                  size="sm"
                  disabled={postingCount}
                  onClick={async () => {
                    if (!token || !activeBranchId) return;
                    const deltas = batches
                      .map((b) => {
                        const raw = counts[b.id];
                        if (raw === undefined || raw === '') return null;
                        const delta = Number(raw) - b.currentQtyUnits;
                        return delta !== 0 ? { batchId: b.id, delta } : null;
                      })
                      .filter((x): x is { batchId: string; delta: number } => Boolean(x));
                    if (deltas.length === 0) return;
                    setPostingCount(true);
                    setError(null);
                    try {
                      for (const d of deltas) {
                        await apiRequest('/app/inventory/adjustments', {
                          method: 'POST',
                          token,
                          branchId: activeBranchId,
                          body: {
                            batchId: d.batchId,
                            adjustmentType: 'ADJUSTMENT_AUDIT',
                            qtyDeltaUnits: d.delta,
                            reasonCode: countNote || 'Physical stock count',
                          },
                        });
                      }
                      setCounts({});
                      await load();
                    } catch (err) {
                      setError(err instanceof ApiClientError ? err.message : 'Stock count posting failed');
                    } finally {
                      setPostingCount(false);
                    }
                  }}
                >
                  {postingCount ? 'Posting...' : 'Approve & Post Variances'}
                </Button>
              ) : null}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Medicine</th>
                  <th className="py-2 pr-3">Batch</th>
                  <th className="py-2 pr-3 text-right">System Qty</th>
                  <th className="py-2 pr-3 text-right">Physical Qty</th>
                  <th className="py-2 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {batches.map((b) => {
                  const val = counts[b.id] ?? '';
                  const variance = val === '' ? 0 : Number(val) - b.currentQtyUnits;
                  return (
                    <tr key={b.id}>
                      <td className="py-2 pr-3 font-medium">{b.medicine.brandName}</td>
                      <td className="py-2 pr-3 font-mono">{b.batchNumber}</td>
                      <td className="py-2 pr-3 text-right font-mono">{b.currentQtyUnits}</td>
                      <td className="py-2 pr-3 text-right">
                        <Input
                          type="number"
                          min={0}
                          className="ml-auto w-24 text-right"
                          value={val}
                          placeholder={String(b.currentQtyUnits)}
                          onChange={(e) => setCounts((prev) => ({ ...prev, [b.id]: e.target.value }))}
                        />
                      </td>
                      <td className="py-2 text-right">
                        {val === '' ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <Badge tone={variance === 0 ? 'success' : variance < 0 ? 'danger' : 'warning'}>
                            {variance > 0 ? `+${variance}` : variance}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {tab === 'batches' ? (
        <div className="space-y-4">
          <div className="flex gap-2">
            <Button size="sm" variant={batchFilter === 'all' ? 'secondary' : 'outline'} onClick={() => setBatchFilter('all')}>All Batches</Button>
            <Button size="sm" variant={batchFilter === 'expiring' ? 'secondary' : 'outline'} onClick={() => setBatchFilter('expiring')}>Expiring ≤ 60d</Button>
            <Button size="sm" variant={batchFilter === 'expired' ? 'secondary' : 'outline'} onClick={() => setBatchFilter('expired')}>Expired</Button>
          </div>

          {hasPermission('inventory.adjust') && batches.length > 0 ? (
            <Card>
              <h2 className="mb-3 text-sm font-semibold">Traceable Stock Adjustment</h2>
              <form onSubmit={onAdjust} className="grid gap-3 md:grid-cols-5">
                <Select value={adjustBatchId} onChange={(e) => setAdjustBatchId(e.target.value)} required className="md:col-span-2">
                  <option value="">Select Batch...</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.medicine.brandName} · {b.batchNumber} (Qty: {b.currentQtyUnits})
                    </option>
                  ))}
                </Select>
                <Select value={adjustType} onChange={(e) => setAdjustType(e.target.value as typeof adjustType)}>
                  <option value="ADJUSTMENT_AUDIT">Physical Audit</option>
                  <option value="ADJUSTMENT_DAMAGE">Damaged Stock</option>
                  <option value="ADJUSTMENT_EXPIRED">Expired Write-off</option>
                </Select>
                <Input type="number" required placeholder="Delta (+/- qty)" value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} />
                <Input required placeholder="Audit Reason *" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} />
                <div className="md:col-span-5 flex justify-end">
                  <Button type="submit" size="sm">Record Ledger Adjustment</Button>
                </div>
              </form>
            </Card>
          ) : null}

          <Card>
            {loading ? (
              <LoadingState />
            ) : batches.length === 0 ? (
              <EmptyState title="No batches found" description="Receive stock via Purchases & GRN to create inventory batches." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-4">Medicine</th>
                      <th className="py-2 pr-4">Batch No</th>
                      <th className="py-2 pr-4">Expiry</th>
                      <th className="py-2 pr-4 text-right">Cost / MRP (₹)</th>
                      <th className="py-2 pr-4 text-right">Qty</th>
                      <th className="py-2">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {batches.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 pr-4 font-medium">{b.medicine.brandName}</td>
                        <td className="py-2.5 pr-4 font-mono">{b.batchNumber}</td>
                        <td className="py-2.5 pr-4">{b.expiryDate.slice(0, 10)}</td>
                        <td className="py-2.5 pr-4 text-right">₹{b.purchaseRate.toFixed(2)} / ₹{b.mrp.toFixed(2)}</td>
                        <td className="py-2.5 pr-4 text-right font-bold">{b.currentQtyUnits}</td>
                        <td className="py-2.5">
                          <Badge tone={b.isQuarantined ? 'danger' : b.currentQtyUnits > 0 ? 'success' : 'neutral'}>
                            {b.isQuarantined ? 'Quarantined' : b.currentQtyUnits > 0 ? 'Available' : 'Depleted'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : tab === 'movements' ? (
        <Card>
          {movements.length === 0 ? (
            <EmptyState title="No stock movements recorded" description="Every GRN, POS sale, transfer, and adjustment appends here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">Time</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Medicine / Batch</th>
                    <th className="py-2 pr-4 text-right">Delta</th>
                    <th className="py-2 pr-4 text-right">Balance</th>
                    <th className="py-2">Reason / Ref</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2 pr-4 whitespace-nowrap">{new Date(m.createdAt).toLocaleString()}</td>
                      <td className="py-2 pr-4"><Badge tone="info">{m.movementType}</Badge></td>
                      <td className="py-2 pr-4">{m.batch.medicine.brandName} ({m.batch.batchNumber})</td>
                      <td className={`py-2 pr-4 text-right font-bold ${m.qtyDeltaUnits >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {m.qtyDeltaUnits > 0 ? `+${m.qtyDeltaUnits}` : m.qtyDeltaUnits}
                      </td>
                      <td className="py-2 pr-4 text-right font-semibold">{m.balanceAfterUnits}</td>
                      <td className="py-2 text-slate-500">{m.reasonCode ?? m.referenceType}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          {hasPermission('inventory.transfer') && otherBranches.length > 0 ? (
            <Card>
              <h2 className="mb-3 text-sm font-semibold">Dispatch Inter-Branch Transfer</h2>
              <form onSubmit={onTransfer} className="grid gap-3 md:grid-cols-4">
                <Select value={toBranchId} onChange={(e) => setToBranchId(e.target.value)} required>
                  <option value="">Destination Branch...</option>
                  {otherBranches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </Select>
                <Select value={transferBatchId} onChange={(e) => setTransferBatchId(e.target.value)} required className="md:col-span-2">
                  <option value="">Source Batch...</option>
                  {batches.filter((b) => !b.isQuarantined && b.currentQtyUnits > 0).map((b) => (
                    <option key={b.id} value={b.id}>{b.medicine.brandName} · {b.batchNumber} (Qty: {b.currentQtyUnits})</option>
                  ))}
                </Select>
                <Input type="number" min={1} required placeholder="Qty Units" value={transferQty} onChange={(e) => setTransferQty(e.target.value)} />
                <div className="md:col-span-4 flex justify-end">
                  <Button type="submit" size="sm">Dispatch Transfer</Button>
                </div>
              </form>
            </Card>
          ) : null}

          <Card>
            {transfers.length === 0 ? (
              <EmptyState title="No inter-branch transfers" description="Create a branch transfer when moving stock between pharmacy locations." />
            ) : (
              <div className="space-y-2 text-xs">
                {transfers.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    <div>
                      <div className="font-mono font-semibold">{t.transferNumber}</div>
                      <div className="text-slate-500">{t.fromBranch.code} → {t.toBranch.code} ({t.items.map((i) => `${i.batchNumber} x${i.qtyUnits}`).join(', ')})</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={t.status === 'RECEIVED' ? 'success' : 'warning'}>{t.status}</Badge>
                      {t.status === 'DISPATCHED' && t.toBranchId === activeBranchId && hasPermission('inventory.transfer') ? (
                        <Button size="sm" onClick={() => onReceiveTransfer(t.id)}>Receive Stock</Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
