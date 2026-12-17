'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { generateUuidV7 } from '@medrishi/shared';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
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

export default function PharmacyPurchasesPage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [grns, setGrns] = useState<GrnDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [medicines, setMedicines] = useState<MedicineDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showGrnForm, setShowGrnForm] = useState(false);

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
      const [grnRes, supRes, medRes] = await Promise.all([
        apiRequest<GrnDto[]>('/app/purchases/grns', { token, branchId: activeBranchId }),
        apiRequest<SupplierDto[]>('/app/suppliers', { token }),
        apiRequest<MedicineDto[]>('/app/medicines', { token, branchId: activeBranchId }),
      ]);
      setGrns(grnRes);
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
      setSupplierInvoiceNo('');
      setBatchNumber('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post GRN');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Purchases & Goods Receipt Notes (GRN)</h1>
          <p className="text-sm text-slate-500">Receive distributor stock with batch, expiry, free quantity, and GST input credit.</p>
        </div>
        {hasPermission('purchase.approve') ? (
          <Button onClick={() => setShowGrnForm((v) => !v)}>
            <Plus className="h-4 w-4" /> Receive GRN
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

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

      <Card>
        {loading ? (
          <LoadingState />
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
    </div>
  );
}
