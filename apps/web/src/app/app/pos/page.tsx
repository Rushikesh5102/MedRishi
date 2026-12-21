'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { calculateGstInclusiveLine, generateUuidV7, roundMoney } from '@medrishi/shared';
import type { PaymentMethod, PosBranchSnapshot, PosSnapshotMedicine } from '@medrishi/types';
import { Badge, Button, Card, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';
import { InvoicePrintModal, type PrintableInvoice } from '@/components/invoice-print';
import {
  clearOfflineDraft,
  enqueueOfflineSale,
  getLocalSnapshot,
  getOfflineDraft,
  listPendingOutbox,
  markOutboxSynced,
  saveLocalSnapshot,
  saveOfflineDraft,
} from '@/lib/offline-pos';

interface CartLine {
  tenantMedicineId: string;
  medicine: PosSnapshotMedicine;
  batchId?: string;
  quantityUnits: number;
  unitSellingPrice: number;
  discountPct: number;
}

export default function PharmacyPosPage() {
  const { token, activeBranchId } = useTenantAuth();
  const searchRef = useRef<HTMLInputElement>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [snapshot, setSnapshot] = useState<PosBranchSnapshot | null>(null);
  const [pendingOutboxCount, setPendingOutboxCount] = useState(0);
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [patientName, setPatientName] = useState('');
  const [patientAddress, setPatientAddress] = useState('');
  const [prescriberName, setPrescriberName] = useState('');
  const [prescriberAddress, setPrescriberAddress] = useState('');

  // Split payments
  const [cashAmt, setCashAmt] = useState('');
  const [upiAmt, setUpiAmt] = useState('');
  const [cardAmt, setCardAmt] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [printableInvoice, setPrintableInvoice] = useState<PrintableInvoice | null>(null);
  const [recentInvoices, setRecentInvoices] = useState<PrintableInvoice[]>([]);
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcPhone, setQcPhone] = useState('');
  const [qcConsent, setQcConsent] = useState(false);
  const [qcSaving, setQcSaving] = useState(false);

  const createQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !qcName.trim() || !/^[6-9]\d{9}$/.test(qcPhone.trim())) {
      setError('Enter customer name and valid 10-digit Indian mobile number.');
      return;
    }
    setQcSaving(true);
    setError(null);
    try {
      await apiRequest('/app/customers', {
        method: 'POST',
        token,
        body: {
          fullName: qcName.trim(),
          phone: qcPhone.trim(),
          dpdpTransactionalConsent: qcConsent,
          dpdpMarketingConsent: false,
        },
      });
      setPatientName(qcName.trim());
      setStatusMsg(`Customer "${qcName.trim()}" saved and selected on bill.`);
      setQcName('');
      setQcPhone('');
      setQcConsent(false);
      setShowQuickCustomer(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create customer');
    } finally {
      setQcSaving(false);
    }
  };

  const refreshOutboxCount = useCallback(async () => {
    if (!activeBranchId) return;
    const pending = await listPendingOutbox(activeBranchId);
    setPendingOutboxCount(pending.length);
  }, [activeBranchId]);

  const loadSnapshotAndRecent = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const snap = await apiRequest<PosBranchSnapshot>('/app/pos/snapshot', {
        token,
        branchId: activeBranchId,
      });
      await saveLocalSnapshot(snap);
      setSnapshot(snap);

      const invs = await apiRequest<PrintableInvoice[]>('/app/pos/invoices', {
        token,
        branchId: activeBranchId,
      });
      setRecentInvoices(invs.slice(0, 8));
    } catch (err) {
      const cached = await getLocalSnapshot(activeBranchId);
      if (cached) {
        setSnapshot(cached);
        setStatusMsg('Loaded offline local POS snapshot (API unreachable).');
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Unable to load POS snapshot');
      }
    } finally {
      await refreshOutboxCount();
      setLoading(false);
    }
  }, [token, activeBranchId, refreshOutboxCount]);

  useEffect(() => {
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  useEffect(() => {
    loadSnapshotAndRecent();
  }, [loadSnapshotAndRecent]);

  // Restore draft on branch load
  useEffect(() => {
    if (!activeBranchId || !snapshot) return;
    getOfflineDraft(activeBranchId).then((draft) => {
      if (draft && draft.items.length > 0 && cart.length === 0) {
        const restored: CartLine[] = [];
        for (const item of draft.items) {
          const med = snapshot.medicines.find((m) => m.id === item.tenantMedicineId);
          if (med) {
            restored.push({
              tenantMedicineId: med.id,
              medicine: med,
              batchId: item.batchId,
              quantityUnits: item.quantityUnits,
              unitSellingPrice: item.unitSellingPrice,
              discountPct: item.discountPct,
            });
          }
        }
        if (restored.length > 0) {
          setCart(restored);
          setPatientName(draft.patientName);
          setPatientAddress(draft.patientAddress);
          setPrescriberName(draft.prescriberName);
          setPrescriberAddress(draft.prescriberAddress);
        }
      }
    });
  }, [activeBranchId, snapshot, cart.length]);

  const syncPendingOutbox = useCallback(async () => {
    if (!token || !activeBranchId) return;
    const pending = await listPendingOutbox(activeBranchId);
    if (pending.length === 0) return;
    setSyncing(true);
    setError(null);
    try {
      await apiRequest('/app/pos/sync', {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          terminalCode: 'WEB01',
          transactions: pending.map((p) => p.payload),
        },
      });
      await markOutboxSynced(pending.map((p) => p.clientTxnUuid));
      setStatusMsg(`Synchronized ${pending.length} offline invoice(s) to central ledger.`);
      await loadSnapshotAndRecent();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Offline sync failed — will retry when online');
    } finally {
      setSyncing(false);
    }
  }, [token, activeBranchId, loadSnapshotAndRecent]);

  // Auto-drain outbox on reconnect
  useEffect(() => {
    if (isOnline && pendingOutboxCount > 0) {
      syncPendingOutbox();
    }
  }, [isOnline, pendingOutboxCount, syncPendingOutbox]);

  // Keyboard shortcuts (F2 search)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const addMedicineToCart = (med: PosSnapshotMedicine) => {
    const firstBatch = med.batches[0];
    if (!firstBatch) {
      setError(`No sellable stock batches available for ${med.brandName}`);
      return;
    }
    setError(null);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.tenantMedicineId === med.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx]!, quantityUnits: next[idx]!.quantityUnits + 1 };
        return next;
      }
      return [
        ...prev,
        {
          tenantMedicineId: med.id,
          medicine: med,
          batchId: firstBatch.id,
          quantityUnits: 1,
          unitSellingPrice: firstBatch.mrp,
          discountPct: 0,
        },
      ];
    });
  };

  const filteredMedicines = (snapshot?.medicines ?? []).filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return m.batches.length > 0;
    return (
      m.brandName.toLowerCase().includes(q) ||
      m.genericComposition.toLowerCase().includes(q) ||
      m.localSku.toLowerCase().includes(q) ||
      (m.barcode && m.barcode.toLowerCase() === q)
    );
  });

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const exactBarcode = snapshot?.medicines.find(
        (m) => m.barcode?.toLowerCase() === search.trim().toLowerCase(),
      );
      const target = exactBarcode ?? filteredMedicines[0];
      if (target) {
        addMedicineToCart(target);
        setSearch('');
      }
    }
  };

  const requiresRxDetails = cart.some(
    (c) =>
      c.medicine.scheduleClass === 'H1' ||
      c.medicine.scheduleClass === 'X' ||
      c.medicine.scheduleClass === 'NDPS',
  );

  const lineSummaries = cart.map((line) => {
    const calc = calculateGstInclusiveLine({
      quantity: line.quantityUnits,
      unitPriceInclusiveOfGst: line.unitSellingPrice,
      discountPct: line.discountPct,
      gstRate: line.medicine.gstRate,
      isInterState: false,
    });
    return { line, calc };
  });

  const rawNetTotal = roundMoney(lineSummaries.reduce((s, x) => s + x.calc.netPayable, 0));
  const grandTotal = Math.round(rawNetTotal);
  const roundOff = roundMoney(grandTotal - rawNetTotal);

  const handleSaveDraft = async () => {
    if (!activeBranchId) return;
    await saveOfflineDraft({
      branchId: activeBranchId,
      items: cart.map((c) => ({
        tenantMedicineId: c.tenantMedicineId,
        batchId: c.batchId,
        quantityUnits: c.quantityUnits,
        unitSellingPrice: c.unitSellingPrice,
        discountPct: c.discountPct,
      })),
      patientName,
      patientAddress,
      prescriberName,
      prescriberAddress,
      updatedAt: new Date().toISOString(),
    });
    setStatusMsg('Draft bill saved locally for recovery.');
  };

  const handleCheckout = async () => {
    if (!activeBranchId || !snapshot || cart.length === 0) return;
    setError(null);

    if (requiresRxDetails && (!patientName.trim() || !prescriberName.trim())) {
      setError('Schedule H1 / X / NDPS items require Patient Name and Prescriber Name.');
      return;
    }

    const payments: Array<{ method: PaymentMethod; amount: number }> = [];
    const cash = Number(cashAmt || 0);
    const upi = Number(upiAmt || 0);
    const card = Number(cardAmt || 0);

    if (cash + upi + card === 0) {
      payments.push({ method: 'CASH', amount: grandTotal });
    } else {
      if (cash > 0) payments.push({ method: 'CASH', amount: cash });
      if (upi > 0) payments.push({ method: 'UPI', amount: upi });
      if (card > 0) payments.push({ method: 'CARD', amount: card });
    }

    const paidSum = roundMoney(payments.reduce((s, p) => s + p.amount, 0));
    if (paidSum + 0.01 < grandTotal) {
      setError(`Payment total ₹${paidSum} is less than Grand Total ₹${grandTotal}`);
      return;
    }

    const clientTxnUuid = generateUuidV7();
    const offlineInvNo = `${snapshot.branchCode}-OFF-${Date.now().toString(36).toUpperCase()}`.slice(0, 32);

    const payload = {
      clientTxnUuid,
      terminalCode: 'WEB01',
      ...(isOnline ? {} : { invoiceNumber: offlineInvNo }),
      ...(patientName.trim() ? { patientName: patientName.trim() } : {}),
      ...(patientAddress.trim() ? { patientAddress: patientAddress.trim() } : {}),
      ...(prescriberName.trim() ? { prescriberName: prescriberName.trim() } : {}),
      ...(prescriberAddress.trim() ? { prescriberAddress: prescriberAddress.trim() } : {}),
      billedAt: new Date().toISOString(),
      items: cart.map((c) => ({
        tenantMedicineId: c.tenantMedicineId,
        batchId: c.batchId,
        quantityUnits: c.quantityUnits,
        unitSellingPrice: c.unitSellingPrice,
        discountPct: c.discountPct,
      })),
      payments,
    };

    setSubmitting(true);
    try {
      if (isOnline && token) {
        const created = await apiRequest<PrintableInvoice>('/app/pos/invoices', {
          method: 'POST',
          token,
          branchId: activeBranchId,
          body: payload,
        });
        setPrintableInvoice(created);
        setStatusMsg(`Invoice ${created.invoiceNumber} billed and committed.`);
        await loadSnapshotAndRecent();
      } else {
        throw new Error('OFFLINE_MODE');
      }
    } catch (err) {
      const shouldQueueOffline =
        !isOnline || (err instanceof Error && err.message === 'OFFLINE_MODE') || !(err instanceof ApiClientError);

      if (shouldQueueOffline) {
        await enqueueOfflineSale({
          clientTxnUuid,
          branchId: activeBranchId,
          terminalCode: 'WEB01',
          payload: { ...payload, invoiceNumber: offlineInvNo },
          grandTotal,
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        });
        const refreshedSnap = await getLocalSnapshot(activeBranchId);
        if (refreshedSnap) setSnapshot(refreshedSnap);
        await refreshOutboxCount();

        setPrintableInvoice({
          invoiceNumber: offlineInvNo,
          billedAt: payload.billedAt,
          syncStatus: 'OFFLINE_QUEUED',
          patientName: payload.patientName,
          prescriberName: payload.prescriberName,
          subtotalTaxable: roundMoney(lineSummaries.reduce((s, x) => s + x.calc.taxableValue, 0)),
          discountTotal: roundMoney(lineSummaries.reduce((s, x) => s + x.calc.discountAmount, 0)),
          cgstTotal: roundMoney(lineSummaries.reduce((s, x) => s + x.calc.cgstAmount, 0)),
          sgstTotal: roundMoney(lineSummaries.reduce((s, x) => s + x.calc.sgstAmount, 0)),
          igstTotal: 0,
          roundOff,
          grandTotal,
          branch: {
            code: snapshot.branchCode,
            name: snapshot.branchName,
            gstin: snapshot.gstin,
            addressLine1: '',
            city: '',
            stateCode: snapshot.stateCode,
            pincode: '',
          },
          items: lineSummaries.map(({ line, calc }) => {
            const b = line.medicine.batches.find((x) => x.id === line.batchId) ?? line.medicine.batches[0]!;
            return {
              medicineName: line.medicine.brandName,
              batchNumber: b.batchNumber,
              expiryDate: b.expiryDate,
              hsnCode: line.medicine.hsnCode,
              quantityUnits: line.quantityUnits,
              mrpPerUnit: b.mrp,
              unitSellingPrice: line.unitSellingPrice,
              gstRate: line.medicine.gstRate,
              lineTotal: calc.netPayable,
            };
          }),
          payments,
        });
        setStatusMsg(`Saved offline (${offlineInvNo}). Queued in local outbox for automatic sync.`);
      } else {
        setError(err instanceof ApiClientError ? err.message : 'Checkout failed');
        setSubmitting(false);
        return;
      }
    }

    setCart([]);
    setCashAmt('');
    setUpiAmt('');
    setCardAmt('');
    setPatientName('');
    setPatientAddress('');
    setPrescriberName('');
    setPrescriberAddress('');
    await clearOfflineDraft(activeBranchId);
    setSubmitting(false);
  };

  if (loading && !snapshot) return <LoadingState label="Preparing POS terminal..." />;

  return (
    <div className="space-y-4">
      {printableInvoice ? (
        <InvoicePrintModal invoice={printableInvoice} onClose={() => setPrintableInvoice(null)} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-bold">POS Billing Counter</h1>
          <Badge tone={isOnline ? 'success' : 'warning'}>
            {isOnline ? <Wifi className="mr-1 h-3 w-3" /> : <WifiOff className="mr-1 h-3 w-3" />}
            {isOnline ? 'Online' : 'Offline Mode (Local SQL/IDB)'}
          </Badge>
          {pendingOutboxCount > 0 ? (
            <Badge tone="warning">Pending Sync: {pendingOutboxCount}</Badge>
          ) : null}
        </div>
        <div className="flex gap-2">
          {pendingOutboxCount > 0 ? (
            <Button size="sm" variant="secondary" onClick={syncPendingOutbox} disabled={syncing}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Sync Outbox ({pendingOutboxCount})
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => setShowQuickCustomer((v) => !v)}>
            + Quick Customer
          </Button>
          <Button size="sm" variant="outline" onClick={loadSnapshotAndRecent}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Snapshot
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
        <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-900">F2</span> Search / Scan
        <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-900">Enter</span> Add First Match
        <span className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-900">FEFO</span> Earliest non-expired batch auto-selected
      </div>

      {showQuickCustomer ? (
        <Card className="p-4">
          <form onSubmit={createQuickCustomer} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <div>
              <label className="mb-1 block text-xs font-medium">Customer Name</label>
              <Input required value={qcName} onChange={(e) => setQcName(e.target.value)} placeholder="Patient / Buyer Name" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Mobile (10 digits)</label>
              <Input required maxLength={10} inputMode="numeric" value={qcPhone} onChange={(e) => setQcPhone(e.target.value)} placeholder="9876543210" />
            </div>
            <label className="flex items-center gap-2 pb-2 text-xs">
              <input type="checkbox" checked={qcConsent} onChange={(e) => setQcConsent(e.target.checked)} />
              DPDP Transactional Consent
            </label>
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={qcSaving}>{qcSaving ? 'Saving...' : 'Save & Select'}</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowQuickCustomer(false)}>Cancel</Button>
            </div>
          </form>
        </Card>
      ) : null}

      {error ? <ErrorState message={error} /> : null}
      {statusMsg ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          {statusMsg}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left: Fast Medicine & Barcode Search */}
        <Card className="lg:col-span-5 space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              ref={searchRef}
              className="pl-9"
              placeholder="[F2] Scan Barcode or Search Brand / Salt / SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
            />
          </div>

          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {filteredMedicines.slice(0, 30).map((med) => {
              const totalQty = med.batches.reduce((s, b) => s + b.currentQtyUnits, 0);
              const firstBatch = med.batches[0];
              return (
                <button
                  key={med.id}
                  type="button"
                  onClick={() => addMedicineToCart(med)}
                  disabled={!firstBatch}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-2.5 text-left text-xs transition hover:border-teal-500 hover:bg-teal-50/40 disabled:opacity-50 dark:border-slate-800 cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span className="truncate">{med.brandName}</span>
                      {med.scheduleClass !== 'OTC' ? (
                        <Badge tone={med.scheduleClass === 'X' || med.scheduleClass === 'H1' ? 'danger' : 'warning'}>
                          Sch {med.scheduleClass}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">{med.genericComposition}</div>
                    {firstBatch ? (
                      <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                        FEFO: {firstBatch.batchNumber} · Exp {firstBatch.expiryDate} · MRP ₹{firstBatch.mrp.toFixed(2)}
                      </div>
                    ) : (
                      <div className="mt-0.5 text-[10px] text-rose-500">Out of Stock</div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold">{totalQty} u</div>
                    <div className="text-[10px] text-slate-400">GST {med.gstRate}%</div>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        {/* Right: Active Cart, Rx Compliance & Split Payment */}
        <Card className="lg:col-span-7 space-y-4 p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Current Bill ({cart.length} items)</h2>
            <Button size="sm" variant="outline" onClick={handleSaveDraft} disabled={cart.length === 0}>
              <Save className="h-3.5 w-3.5" /> Save Draft
            </Button>
          </div>

          {cart.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 py-10 text-center text-xs text-slate-500 dark:border-slate-700">
              Scan barcode or click a medicine on the left to begin billing.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-2">Medicine & Batch (FEFO)</th>
                    <th className="py-2 pr-2 w-20">Qty</th>
                    <th className="py-2 pr-2 w-24">Price (₹)</th>
                    <th className="py-2 pr-2 w-16">Disc%</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lineSummaries.map(({ line, calc }, idx) => {
                    const selectedBatch =
                      line.medicine.batches.find((b) => b.id === line.batchId) ?? line.medicine.batches[0];
                    return (
                      <tr key={line.tenantMedicineId}>
                        <td className="py-2 pr-2">
                          <div className="font-semibold">{line.medicine.brandName}</div>
                          <Select
                            className="mt-1 h-7 text-[11px]"
                            value={line.batchId ?? ''}
                            onChange={(e) => {
                              const b = line.medicine.batches.find((x) => x.id === e.target.value);
                              setCart((prev) =>
                                prev.map((c, i) =>
                                  i === idx
                                    ? {
                                        ...c,
                                        batchId: e.target.value,
                                        unitSellingPrice: b ? b.mrp : c.unitSellingPrice,
                                      }
                                    : c,
                                ),
                              );
                            }}
                          >
                            {line.medicine.batches.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.batchNumber} (Exp {b.expiryDate} · Qty {b.currentQtyUnits} · MRP ₹{b.mrp})
                              </option>
                            ))}
                          </Select>
                        </td>
                        <td className="py-2 pr-2">
                          <Input
                            type="number"
                            min={1}
                            className="h-8 text-xs"
                            value={line.quantityUnits}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              setCart((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, quantityUnits: val } : c)),
                              );
                            }}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <Input
                            type="number"
                            step="0.01"
                            max={selectedBatch?.mrp}
                            className="h-8 text-xs"
                            value={line.unitSellingPrice}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0;
                              setCart((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, unitSellingPrice: val } : c)),
                              );
                            }}
                          />
                        </td>
                        <td className="py-2 pr-2">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            className="h-8 text-xs"
                            value={line.discountPct}
                            onChange={(e) => {
                              const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                              setCart((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, discountPct: val } : c)),
                              );
                            }}
                          />
                        </td>
                        <td className="py-2 text-right font-semibold">₹{calc.netPayable.toFixed(2)}</td>
                        <td className="py-2 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-500 hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {requiresRxDetails ? (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4" />
                Statutory Schedule H1 / X / NDPS Register Fields Required
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input placeholder="Patient Full Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="h-8 text-xs" />
                <Input placeholder="Patient Address" value={patientAddress} onChange={(e) => setPatientAddress(e.target.value)} className="h-8 text-xs" />
                <Input placeholder="Prescriber (Dr.) Name *" value={prescriberName} onChange={(e) => setPrescriberName(e.target.value)} className="h-8 text-xs" />
                <Input placeholder="Prescriber Address / Reg No." value={prescriberAddress} onChange={(e) => setPrescriberAddress(e.target.value)} className="h-8 text-xs" />
              </div>
            </div>
          ) : null}

          <div className="grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-3 dark:border-slate-800">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">Cash (₹)</label>
              <Input type="number" step="0.01" placeholder={String(grandTotal)} value={cashAmt} onChange={(e) => setCashAmt(e.target.value)} className="h-9 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">UPI (₹)</label>
              <Input type="number" step="0.01" placeholder="0" value={upiAmt} onChange={(e) => setUpiAmt(e.target.value)} className="h-9 text-xs" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-500">Card (₹)</label>
              <Input type="number" step="0.01" placeholder="0" value={cardAmt} onChange={(e) => setCardAmt(e.target.value)} className="h-9 text-xs" />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500">Round Off: ₹{roundOff.toFixed(2)}</div>
              <div className="text-2xl font-bold text-teal-700 dark:text-teal-400">
                Grand Total: ₹{grandTotal.toFixed(2)}
              </div>
            </div>
            <Button size="lg" disabled={cart.length === 0 || submitting} onClick={handleCheckout}>
              {submitting ? 'Processing...' : isOnline ? 'Complete Sale & Print' : 'Save Offline & Print'}
            </Button>
          </div>
        </Card>
      </div>

      {/* Recent Invoices with Reprint */}
      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold">Recent Branch Invoices</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-4">Invoice No</th>
                <th className="py-2 pr-4">Billed At</th>
                <th className="py-2 pr-4">Sync Mode</th>
                <th className="py-2 pr-4 text-right">Total (₹)</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentInvoices.map((inv) => (
                <tr key={inv.invoiceNumber}>
                  <td className="py-2 pr-4 font-mono font-semibold">{inv.invoiceNumber}</td>
                  <td className="py-2 pr-4">{new Date(inv.billedAt).toLocaleString()}</td>
                  <td className="py-2 pr-4"><Badge tone="info">{inv.syncStatus}</Badge></td>
                  <td className="py-2 pr-4 text-right font-semibold">₹{inv.grandTotal.toFixed(2)}</td>
                  <td className="py-2 text-right space-x-2">
                    <Button size="sm" variant="outline" onClick={() => setPrintableInvoice(inv)}>
                      <Printer className="h-3.5 w-3.5" /> Reprint
                    </Button>
                  </td>
                </tr>
              ))}
              {recentInvoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No invoices recorded in this branch yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
