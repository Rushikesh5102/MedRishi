'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Check, Plus, X } from 'lucide-react';
import type { PrescriptionSafetyWarning } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface PrescriptionRow {
  id: string;
  patientName: string;
  prescriberName: string;
  prescriberRegNo: string | null;
  rxDate: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  itemsJson: Array<{ rawText: string; isIllegible?: boolean }>;
  safetyWarningsJson: PrescriptionSafetyWarning[];
}

export default function PharmacyPrescriptionsPage() {
  const { token, activeBranchId } = useTenantAuth();
  const [rows, setRows] = useState<PrescriptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [patientName, setPatientName] = useState('');
  const [prescriberName, setPrescriberName] = useState('');
  const [prescriberRegNo, setPrescriberRegNo] = useState('');
  const [rxDate, setRxDate] = useState(new Date().toISOString().slice(0, 10));
  const [rawText, setRawText] = useState('');
  const [isIllegible, setIsIllegible] = useState(false);

  const load = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<PrescriptionRow[]>('/app/prescriptions', {
        token,
        branchId: activeBranchId,
      });
      setRows(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load prescriptions');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      await apiRequest('/app/prescriptions', {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          patientName,
          prescriberName,
          ...(prescriberRegNo.trim() ? { prescriberRegNo: prescriberRegNo.trim() } : {}),
          rxDate,
          items: [{ rawText, isIllegible }],
        },
      });
      setShowCreate(false);
      setPatientName('');
      setPrescriberName('');
      setRawText('');
      setIsIllegible(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to capture prescription');
    }
  };

  const onVerify = async (id: string, decision: 'VERIFIED' | 'REJECTED') => {
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      await apiRequest(`/app/prescriptions/${id}/verify`, {
        method: 'PATCH',
        token,
        branchId: activeBranchId,
        body: { decision },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Verification failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Prescription Verification Queue</h1>
          <p className="text-sm text-slate-500">
            Safety-checked Rx workflow (allergies, duplicate ingredients, illegible flags). Only Registered Pharmacists can verify.
          </p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" /> Capture Prescription
        </Button>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      {showCreate ? (
        <Card>
          <form onSubmit={onCreate} className="grid gap-3 md:grid-cols-4">
            <Input placeholder="Patient Name *" required value={patientName} onChange={(e) => setPatientName(e.target.value)} />
            <Input placeholder="Prescriber Name *" required value={prescriberName} onChange={(e) => setPrescriberName(e.target.value)} />
            <Input placeholder="Prescriber Reg No" value={prescriberRegNo} onChange={(e) => setPrescriberRegNo(e.target.value)} />
            <Input type="date" required value={rxDate} onChange={(e) => setRxDate(e.target.value)} />
            <Input placeholder="Prescribed Medicine & Strength *" required value={rawText} onChange={(e) => setRawText(e.target.value)} className="md:col-span-3" />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={isIllegible} onChange={(e) => setIsIllegible(e.target.checked)} />
              Flag as Illegible / Uncertain
            </label>
            <div className="md:col-span-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit">Submit for Pharmacist Review</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        {loading ? (
          <LoadingState />
        ) : rows.length === 0 ? (
          <EmptyState title="No prescriptions captured" description="Capture prescriptions to run allergy & duplicate-salt safety checks." />
        ) : (
          <div className="space-y-3">
            {rows.map((rx) => (
              <div key={rx.id} className="rounded-lg border border-slate-200 p-4 text-xs dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold">{rx.patientName}</span> · Dr. {rx.prescriberName} ({rx.rxDate.slice(0, 10)})
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={rx.verificationStatus === 'VERIFIED' ? 'success' : rx.verificationStatus === 'REJECTED' ? 'danger' : 'warning'}>
                      {rx.verificationStatus}
                    </Badge>
                    {rx.verificationStatus === 'PENDING' ? (
                      <>
                        <Button size="sm" onClick={() => onVerify(rx.id, 'VERIFIED')}><Check className="h-3.5 w-3.5" /> Verify</Button>
                        <Button size="sm" variant="danger" onClick={() => onVerify(rx.id, 'REJECTED')}><X className="h-3.5 w-3.5" /></Button>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="mt-2 text-slate-600 dark:text-slate-300">
                  Items: {rx.itemsJson.map((i) => i.rawText).join(', ')}
                </div>
                {rx.safetyWarningsJson.length > 0 ? (
                  <div className="mt-2 space-y-1 rounded bg-amber-50 p-2 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    {rx.safetyWarningsJson.map((w, i) => (
                      <div key={i}><AlertTriangle className="mr-1 inline h-3 w-3" /> [{w.code}] {w.message}</div>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
