'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface MedicineItem {
  id: string;
  localSku: string;
  barcode: string | null;
  brandName: string;
  genericComposition: string;
  manufacturerName: string | null;
  dosageForm: string;
  packLabel: string;
  hsnCode: string;
  gstRate: number;
  scheduleClass: string;
  minStockLevel: number;
  totalBranchQty: number;
}

export default function PharmacyMedicinesPage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [localSku, setLocalSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [brandName, setBrandName] = useState('');
  const [genericComposition, setGenericComposition] = useState('');
  const [manufacturerName, setManufacturerName] = useState('');
  const [hsnCode, setHsnCode] = useState('3004');
  const [gstRate, setGstRate] = useState('12');
  const [scheduleClass, setScheduleClass] = useState('OTC');
  const [minStockLevel, setMinStockLevel] = useState('10');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await apiRequest<MedicineItem[]>(`/app/medicines${qs}`, {
        token,
        branchId: activeBranchId,
      });
      setMedicines(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load medicines');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId, search]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await apiRequest('/app/medicines', {
        method: 'POST',
        token,
        body: {
          localSku,
          ...(barcode.trim() ? { barcode: barcode.trim() } : {}),
          brandName,
          genericComposition,
          ...(manufacturerName.trim() ? { manufacturerName: manufacturerName.trim() } : {}),
          hsnCode,
          gstRate: Number(gstRate),
          scheduleClass,
          minStockLevel: Number(minStockLevel),
        },
      });
      setShowCreate(false);
      setLocalSku('');
      setBarcode('');
      setBrandName('');
      setGenericComposition('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to create medicine');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Medicine Master</h1>
          <p className="text-sm text-slate-500">Organization medicine catalog with HSN, GST slabs, and regulatory schedule flags.</p>
        </div>
        {hasPermission('medicine.create') ? (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" /> Add Medicine
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-3 md:grid-cols-3">
            <Input placeholder="Local SKU (e.g. MED-001) *" required value={localSku} onChange={(e) => setLocalSku(e.target.value)} />
            <Input placeholder="Barcode / EAN (optional)" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
            <Input placeholder="Brand Name *" required value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            <Input placeholder="Generic Salt Composition *" required value={genericComposition} onChange={(e) => setGenericComposition(e.target.value)} className="md:col-span-2" />
            <Input placeholder="Manufacturer" value={manufacturerName} onChange={(e) => setManufacturerName(e.target.value)} />
            <Input placeholder="HSN Code (e.g. 3004)" required value={hsnCode} onChange={(e) => setHsnCode(e.target.value)} />
            <Select value={gstRate} onChange={(e) => setGstRate(e.target.value)}>
              <option value="0">0% GST (Nil)</option>
              <option value="5">5% GST</option>
              <option value="12">12% GST</option>
              <option value="18">18% GST</option>
            </Select>
            <Select value={scheduleClass} onChange={(e) => setScheduleClass(e.target.value)}>
              <option value="OTC">OTC</option>
              <option value="H">Schedule H</option>
              <option value="H1">Schedule H1</option>
              <option value="X">Schedule X</option>
              <option value="C_C1">Schedule C / C(1)</option>
              <option value="NDPS">NDPS</option>
            </Select>
            <Input type="number" placeholder="Min Stock Alert Level" value={minStockLevel} onChange={(e) => setMinStockLevel(e.target.value)} />
            <div className="md:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Save Medicine</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card className="p-4 space-y-4">
        <Input placeholder="Search SKU, brand, composition, or barcode..." value={search} onChange={(e) => setSearch(e.target.value)} />
        {loading ? (
          <LoadingState />
        ) : medicines.length === 0 ? (
          <EmptyState title="No medicines in catalog" description="Add medicines manually or receive a Purchase GRN after adding SKUs." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">SKU / Barcode</th>
                  <th className="py-2 pr-4">Brand & Composition</th>
                  <th className="py-2 pr-4">HSN / GST</th>
                  <th className="py-2 pr-4">Schedule</th>
                  <th className="py-2 text-right">Branch Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {medicines.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-4 font-mono text-xs">
                      <div>{m.localSku}</div>
                      {m.barcode ? <div className="text-slate-400">{m.barcode}</div> : null}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium">{m.brandName}</div>
                      <div className="text-xs text-slate-500">{m.genericComposition}</div>
                    </td>
                    <td className="py-2.5 pr-4 text-xs">{m.hsnCode} · {m.gstRate}%</td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={m.scheduleClass === 'X' || m.scheduleClass === 'H1' ? 'danger' : m.scheduleClass === 'OTC' ? 'neutral' : 'warning'}>
                        {m.scheduleClass}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right font-semibold">{m.totalBranchQty} u</td>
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
