'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface RegisterEntry {
  id: string;
  registerType: string;
  serialNo: number;
  entryDate: string;
  invoiceNumber: string;
  patientName: string;
  prescriberName: string;
  drugName: string;
  batchNumber: string;
  qtySupplied: number;
  openingBalance: number;
  closingBalance: number;
  retentionUntil: string;
}

interface GstSummaryDto {
  hsnSummary: Array<{
    hsnCode: string;
    gstRate: number;
    taxableValue: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalInvoiceValue: number;
  }>;
  gstr3bSummary: {
    outwardTaxableSupplies: number;
    outputTaxTotal: number;
    eligibleInputTaxCredit: number;
    netGstPayable: number;
  };
}

interface TrialBalanceDto {
  rows: Array<{ code: string; name: string; accountType: string; totalDebit: number; totalCredit: number; netBalance: number }>;
  totals: { debit: number; credit: number };
}

export default function PharmacyAccountingCompliancePage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [tab, setTab] = useState<'registers' | 'gst' | 'ledger'>('registers');
  const [regType, setRegType] = useState<'ALL' | 'SCHEDULE_H1' | 'SCHEDULE_X' | 'NDPS'>('ALL');
  const [registers, setRegisters] = useState<RegisterEntry[]>([]);
  const [gst, setGst] = useState<GstSummaryDto | null>(null);
  const [trial, setTrial] = useState<TrialBalanceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [gstRes, tbRes, regRes] = await Promise.all([
        apiRequest<GstSummaryDto>('/app/gst/summary', { token, branchId: activeBranchId }),
        apiRequest<TrialBalanceDto>('/app/accounting/trial-balance', { token }),
        hasPermission('audit.view')
          ? apiRequest<RegisterEntry[]>(
              `/app/compliance/registers${regType === 'ALL' ? '' : `?type=${regType}`}`,
              { token, branchId: activeBranchId },
            )
          : Promise.resolve([]),
      ]);
      setGst(gstRes);
      setTrial(tbRes);
      setRegisters(regRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load compliance & accounting data');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId, regType, hasPermission]);

  useEffect(() => {
    load();
  }, [load]);

  const exportRegistersCsv = () => {
    const header = 'Register,SerialNo,Date,InvoiceNo,Patient,Prescriber,Drug,Batch,QtySupplied,Opening,Closing,RetentionUntil\n';
    const body = registers
      .map((r) =>
        [
          r.registerType,
          r.serialNo,
          r.entryDate.slice(0, 10),
          r.invoiceNumber,
          `"${r.patientName}"`,
          `"${r.prescriberName}"`,
          `"${r.drugName}"`,
          r.batchNumber,
          r.qtySupplied,
          r.openingBalance,
          r.closingBalance,
          r.retentionUntil.slice(0, 10),
        ].join(','),
      )
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statutory-register-${regType.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">GST, Accounting & Statutory Registers</h1>
          <p className="text-sm text-slate-500">Schedule H1/X/NDPS registers, GSTR-1/3B HSN summaries, and double-entry trial balance.</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'registers' ? 'primary' : 'outline'} onClick={() => setTab('registers')}>Statutory Registers</Button>
          <Button size="sm" variant={tab === 'gst' ? 'primary' : 'outline'} onClick={() => setTab('gst')}>GST Summary</Button>
          <Button size="sm" variant={tab === 'ledger' ? 'primary' : 'outline'} onClick={() => setTab('ledger')}>Trial Balance</Button>
        </div>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {loading ? <LoadingState /> : null}

      {!loading && tab === 'registers' ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Select className="w-56" value={regType} onChange={(e) => setRegType(e.target.value as typeof regType)}>
              <option value="ALL">All Registers (H1 / X / NDPS)</option>
              <option value="SCHEDULE_H1">Schedule H1 (3+ yrs)</option>
              <option value="SCHEDULE_X">Schedule X (5+ yrs)</option>
              <option value="NDPS">NDPS Ledger (5+ yrs)</option>
            </Select>
            <Button size="sm" variant="outline" onClick={exportRegistersCsv} disabled={registers.length === 0}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
          {registers.length === 0 ? (
            <EmptyState title="No statutory register entries" description="Dispensing Schedule H1, Schedule X, or NDPS drugs automatically appends immutable register rows here." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Reg / #</th>
                    <th className="py-2 pr-3">Date / Inv</th>
                    <th className="py-2 pr-3">Patient</th>
                    <th className="py-2 pr-3">Prescriber</th>
                    <th className="py-2 pr-3">Drug / Batch</th>
                    <th className="py-2 pr-3 text-right">Qty (Open→Close)</th>
                    <th className="py-2">Retain Until</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {registers.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3"><Badge tone="danger">{r.registerType}</Badge> #{r.serialNo}</td>
                      <td className="py-2 pr-3">{r.entryDate.slice(0, 10)} · <span className="font-mono">{r.invoiceNumber}</span></td>
                      <td className="py-2 pr-3">{r.patientName}</td>
                      <td className="py-2 pr-3">{r.prescriberName}</td>
                      <td className="py-2 pr-3">{r.drugName} ({r.batchNumber})</td>
                      <td className="py-2 pr-3 text-right font-mono">{r.qtySupplied} ({r.openingBalance}→{r.closingBalance})</td>
                      <td className="py-2">{r.retentionUntil.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}

      {!loading && tab === 'gst' && gst ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-4">
            <Card><div className="text-xs text-slate-500">Outward Taxable</div><div className="mt-1 text-xl font-bold">₹{gst.gstr3bSummary.outwardTaxableSupplies.toFixed(2)}</div></Card>
            <Card><div className="text-xs text-slate-500">Output GST</div><div className="mt-1 text-xl font-bold">₹{gst.gstr3bSummary.outputTaxTotal.toFixed(2)}</div></Card>
            <Card><div className="text-xs text-slate-500">Eligible Input ITC</div><div className="mt-1 text-xl font-bold text-emerald-600">₹{gst.gstr3bSummary.eligibleInputTaxCredit.toFixed(2)}</div></Card>
            <Card><div className="text-xs text-slate-500">Net GST Payable</div><div className="mt-1 text-xl font-bold">₹{gst.gstr3bSummary.netGstPayable.toFixed(2)}</div></Card>
          </div>
          <Card>
            <h2 className="mb-3 text-sm font-semibold">GSTR-1 HSN-Wise Summary</h2>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2">HSN</th><th className="py-2">Rate</th><th className="py-2 text-right">Taxable</th>
                  <th className="py-2 text-right">CGST</th><th className="py-2 text-right">SGST</th><th className="py-2 text-right">IGST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {gst.hsnSummary.map((h, i) => (
                  <tr key={i}>
                    <td className="py-2 font-mono">{h.hsnCode}</td>
                    <td className="py-2">{h.gstRate}%</td>
                    <td className="py-2 text-right">₹{h.taxableValue.toFixed(2)}</td>
                    <td className="py-2 text-right">₹{h.cgstAmount.toFixed(2)}</td>
                    <td className="py-2 text-right">₹{h.sgstAmount.toFixed(2)}</td>
                    <td className="py-2 text-right">₹{h.igstAmount.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'ledger' && trial ? (
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Organization Trial Balance</h2>
            <Badge tone={Math.abs(trial.totals.debit - trial.totals.credit) < 0.01 ? 'success' : 'danger'}>
              Dr ₹{trial.totals.debit.toFixed(2)} = Cr ₹{trial.totals.credit.toFixed(2)}
            </Badge>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Code</th><th className="py-2">Account</th><th className="py-2">Type</th>
                <th className="py-2 text-right">Debit</th><th className="py-2 text-right">Credit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {trial.rows.map((r) => (
                <tr key={r.code}>
                  <td className="py-2 font-mono">{r.code}</td>
                  <td className="py-2 font-medium">{r.name}</td>
                  <td className="py-2">{r.accountType}</td>
                  <td className="py-2 text-right">₹{r.totalDebit.toFixed(2)}</td>
                  <td className="py-2 text-right">₹{r.totalCredit.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : null}
    </div>
  );
}
