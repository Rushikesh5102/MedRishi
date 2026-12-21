'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { generateUuidV7 } from '@medrishi/shared';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Select, TableSkeleton } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface SupplierDto {
  id: string;
  name: string;
}
interface MedicineDto {
  id: string;
  brandName: string;
  localSku: string;
  gstRate: number;
}
interface GrnDto {
  id: string;
  grnNumber: string;
  supplierInvoiceNo: string;
  supplierInvoiceDate: string;
  subtotalTaxable: number;
  gstTotal: number;
  netTotal: number;
  supplier: { name: string };
  items: Array<{ batchNumber: string; billedQtyUnits: number; freeQtyUnits: number; effectiveUnitCost: number }>;
}

interface PurchaseOrderDto {
  id: string;
  poNumber: string;
  status: string;
  supplierId: string;
  supplier: { name: string };
  expectedDate: string | null;
  createdAt: string;
  items: Array<{
    tenantMedicineId: string;
    orderedQtyUnits: number;
    expectedUnitRate: number;
    medicine: { brandName: string; localSku: string };
  }>;
}

export default function PharmacyPurchasesPage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [tab, setTab] = useState<'grns' | 'orders'>('grns');
  const [grns, setGrns] = useState<GrnDto[]>([]);
  const [orders, setOrders] = useState<PurchaseOrderDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [medicines, setMedicines] = useState<MedicineDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showGrnForm, setShowGrnForm] = useState(false);
  const [showPoForm, setShowPoForm] = useState(false);
  const [linkedPoId, setLinkedPoId] = useState<string | null>(null);

  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [supplierInvoiceDate, setSupplierInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [medicineId, setMedicineId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('2028-06-30');
  const [billedQty, setBilledQty] = useState('10');
  const [freeQty, setFreeQty] = useState('0');
  const [purchaseRate, setPurchaseRate] = useState('');
  const [mrp, setMrp] = useState('');
  const [gstRate, setGstRate] = useState('12');

  const load = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const [grnRes, poRes, supRes, medRes] = await Promise.all([
        apiRequest<GrnDto[]>('/app/purchases/grns', { token, branchId: activeBranchId }),
        apiRequest<PurchaseOrderDto[]>('/app/purchases/orders', { token, branchId: activeBranchId }),
        apiRequest<SupplierDto[]>('/app/suppliers', { token }),
        apiRequest<MedicineDto[]>('/app/medicines', { token, branchId: activeBranchId }),
      ]);
      setGrns(grnRes);
      setOrders(poRes);
      setSuppliers(supRes);
      setMedicines(medRes);
      if (supRes[0] && !supplierId) setSupplierId(supRes[0].id);
      if (medRes[0] && !medicineId) {
        setMedicineId(medRes[0].id);
        setGstRate(String(medRes[0].gstRate));
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId, supplierId, medicineId]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      await apiRequest('/app/purchases/orders', {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          supplierId,
          items: [
            {
              tenantMedicineId: medicineId,
              orderedQtyUnits: Number(billedQty),
              expectedUnitRate: Number(purchaseRate || '0'),
            },
          ],
        },
      });
      setShowPoForm(false);
      setTab('orders');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create Purchase Order');
    }
  };

  const receiveFromPo = (po: PurchaseOrderDto) => {
    setLinkedPoId(po.id);
    setSupplierId(po.supplierId);
    const first = po.items[0];
    if (first) {
      setMedicineId(first.tenantMedicineId);
      setBilledQty(String(first.orderedQtyUnits));
      setPurchaseRate(String(first.expectedUnitRate));
      const med = medicines.find((m) => m.id === first.tenantMedicineId);
      if (med) setGstRate(String(med.gstRate));
    }
    setTab('grns');
    setShowGrnForm(true);
    setShowPoForm(false);
  };

  const onCreateGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1'}/app/purchases/grns`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Branch-Id': activeBranchId,
          'Idempotency-Key': generateUuidV7(),
        },
        credentials: 'include',
        body: JSON.stringify({
          supplierId,
          ...(linkedPoId ? { purchaseOrderId: linkedPoId } : {}),
          supplierInvoiceNo,
          supplierInvoiceDate,
          items: [
            {
              tenantMedicineId: medicineId,
              batchNumber,
              expiryDate,
              billedQtyUnits: Number(billedQty),
              freeQtyUnits: Number(freeQty),
              purchaseRatePerUnit: Number(purchaseRate),
              mrpPerUnit: Number(mrp),
              gstRate: Number(gstRate),
            },
          ],
        }),
      });
      const json = (await res.json()) as { error?: { message: string } };
      if (!res.ok || json.error) {
        throw new Error(json.error?.message ?? 'Failed to post GRN');
      }
      setShowGrnForm(false);
      setLinkedPoId(null);
      setSupplierInvoiceNo('');
      setBatchNumber('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post GRN');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Purchases & Goods Receipt Notes (GRN)</h1>
          <p className="text-sm text-slate-500">Purchase Orders → Receive GRN → Inventory Batch &amp; GST Input Credit Ledger.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={tab === 'grns' ? 'primary' : 'outline'} onClick={() => setTab('grns')}>GRNs ({grns.length})</Button>
          <Button size="sm" variant={tab === 'orders' ? 'primary' : 'outline'} onClick={() => setTab('orders')}>Purchase Orders ({orders.length})</Button>
          {hasPermission('purchase.create') ? (
            <Button size="sm" variant="outline" onClick={() => { setShowPoForm((v) => !v); setShowGrnForm(false); }}>
              <Plus className="h-3.5 w-3.5" /> New PO
            </Button>
          ) : null}
          {hasPermission('purchase.approve') ? (
            <Button size="sm" onClick={() => { setLinkedPoId(null); setShowGrnForm((v) => !v); setShowPoForm(false); }}>
              <Plus className="h-3.5 w-3.5" /> Receive GRN
            </Button>
          ) : null}
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showPoForm ? (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Create Purchase Order</h2>
          <form onSubmit={onCreatePo} className="grid gap-3 md:grid-cols-4">
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              <option value="">Select Supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
            <Select value={medicineId} onChange={(e) => setMedicineId(e.target.value)} required>
              <option value="">Select Medicine...</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>{m.brandName} ({m.localSku})</option>
              ))}
            </Select>
            <Input type="number" min={1} required placeholder="Order Qty *" value={billedQty} onChange={(e) => setBilledQty(e.target.value)} />
            <Input type="number" step="0.01" required placeholder="Expected Rate/Unit *" value={purchaseRate} onChange={(e) => setPurchaseRate(e.target.value)} />
            <div className="md:col-span-4 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowPoForm(false)}>Cancel</Button>
              <Button type="submit">Save Purchase Order</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {linkedPoId && showGrnForm ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          Receiving against linked Purchase Order — posting this GRN will mark the PO as RECEIVED.
        </div>
      ) : null}

      {showGrnForm ? (
        <Card>
          <form onSubmit={onCreateGrn} className="grid gap-3 md:grid-cols-4">
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              <option value="">Select Supplier...</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
            <Input placeholder="Supplier Invoice No *" required value={supplierInvoiceNo} onChange={(e) => setSupplierInvoiceNo(e.target.value)} />
            <Input type="date" required value={supplierInvoiceDate} onChange={(e) => setSupplierInvoiceDate(e.target.value)} />
            <Select
              value={medicineId}
              onChange={(e) => {
                const m = medicines.find((x) => x.id === e.target.value);
                setMedicineId(e.target.value);
                if (m) setGstRate(String(m.gstRate));
              }}
              required
            >
              <option value="">Select Medicine...</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>{m.brandName} ({m.localSku})</option>
              ))}
            </Select>
            <Input placeholder="Batch Number *" required value={batchNumber} onChange={(e) => setBatchNumber(e.target.value)} />
            <Input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            <Input type="number" min={1} required placeholder="Billed Qty *" value={billedQty} onChange={(e) => setBilledQty(e.target.value)} />
            <Input type="number" min={0} placeholder="Free Qty" value={freeQty} onChange={(e) => setFreeQty(e.target.value)} />
            <Input type="number" step="0.01" required placeholder="Purchase Rate/Unit *" value={purchaseRate} onChange={(e) => setPurchaseRate(e.target.value)} />
            <Input type="number" step="0.01" required placeholder="MRP/Unit *" value={mrp} onChange={(e) => setMrp(e.target.value)} />
            <Input type="number" step="0.01" required placeholder="GST %" value={gstRate} onChange={(e) => setGstRate(e.target.value)} />
            <div className="md:col-span-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowGrnForm(false)}>Cancel</Button>
              <Button type="submit">Post GRN to Inventory & Ledger</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {tab === 'orders' ? (
        <Card>
          {loading ? (
            <TableSkeleton rows={5} cols={5} />
          ) : orders.length === 0 ? (
            <EmptyState title="No purchase orders yet" description="Click New PO to create an order and later convert it directly into a GRN." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-4">PO No</th>
                    <th className="py-2 pr-4">Supplier</th>
                    <th className="py-2 pr-4">Items Ordered</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {orders.map((po) => (
                    <tr key={po.id}>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{po.poNumber}</td>
                      <td className="py-2.5 pr-4">{po.supplier.name}</td>
                      <td className="py-2.5 pr-4">
                        {po.items.map((it, idx) => (
                          <Badge key={idx} tone="info" className="mr-1">
                            {it.medicine.brandName}: {it.orderedQtyUnits} @ ₹{it.expectedUnitRate}
                          </Badge>
                        ))}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge tone={po.status === 'RECEIVED' ? 'success' : 'warning'}>{po.status}</Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {po.status === 'OPEN' && hasPermission('purchase.approve') ? (
                          <Button size="sm" variant="outline" onClick={() => receiveFromPo(po)}>Receive GRN</Button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
      <Card>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : grns.length === 0 ? (
          <EmptyState title="No GRNs posted yet" description="Ensure you have added a Supplier and Medicine first, then click Receive GRN." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">GRN No</th>
                  <th className="py-2 pr-4">Supplier / Inv</th>
                  <th className="py-2 pr-4">Batches Received</th>
                  <th className="py-2 pr-4 text-right">Taxable</th>
                  <th className="py-2 pr-4 text-right">GST</th>
                  <th className="py-2 text-right">Net Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {grns.map((g) => (
                  <tr key={g.id}>
                    <td className="py-2.5 pr-4 font-mono font-semibold">{g.grnNumber}</td>
                    <td className="py-2.5 pr-4">{g.supplier.name} · {g.supplierInvoiceNo}</td>
                    <td className="py-2.5 pr-4">
                      {g.items.map((i, idx) => (
                        <Badge key={idx} tone="info" className="mr-1">
                          {i.batchNumber}: {i.billedQtyUnits}+{i.freeQtyUnits}f (₹{i.effectiveUnitCost}/u)
                        </Badge>
                      ))}
                    </td>
                    <td className="py-2.5 pr-4 text-right">₹{g.subtotalTaxable.toFixed(2)}</td>
                    <td className="py-2.5 pr-4 text-right">₹{g.gstTotal.toFixed(2)}</td>
                    <td className="py-2.5 text-right font-bold">₹{g.netTotal.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      )}
    </div>
  );
}
