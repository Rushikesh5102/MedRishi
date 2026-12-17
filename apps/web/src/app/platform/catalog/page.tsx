'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

interface ProviderStatus {
  id: string;
  name: string;
  status: string;
  notes: string;
}

interface CandidateRow {
  id: string;
  sourceName: string;
  sourceRecordId: string;
  brandName: string;
  compositionSignatureHash: string;
  duplicateProductId: string | null;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

interface VerifiedPackRow {
  id: string;
  productId: string;
  brandName: string;
  compositionSummary: string;
  dosageForm: string;
  releaseCharacteristic: string;
  manufacturerName: string;
  packLabel: string;
  scheduleClass: string;
  mrpReference: number | null;
  nppaCeilingPrice: number | null;
  isNlemScheduled: boolean;
  isBanned: boolean;
}

export default function PlatformCatalogPage() {
  const { token, user } = usePlatformAuth();
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [candidates, setCandidates] = useState<CandidateRow[]>([]);
  const [packs, setPacks] = useState<VerifiedPackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSubmit, setShowSubmit] = useState(false);

  const [sourceName, setSourceName] = useState('CDSCO');
  const [sourceRecordId, setSourceRecordId] = useState('');
  const [brandName, setBrandName] = useState('');
  const [manufacturerName, setManufacturerName] = useState('');
  const [innName, setInnName] = useState('');
  const [saltName, setSaltName] = useState('');
  const [strengthValue, setStrengthValue] = useState('');
  const [strengthUnit, setStrengthUnit] = useState('mg');
  const [dosageForm, setDosageForm] = useState('Tablet');
  const [releaseCharacteristic, setReleaseCharacteristic] = useState('IR');
  const [scheduleClass, setScheduleClass] = useState('OTC');
  const [therapeuticClass, setTherapeuticClass] = useState('');

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [provRes, candRes, packRes] = await Promise.all([
        apiRequest<{ providers: ProviderStatus[] }>('/platform/catalog/providers', { token }),
        apiRequest<CandidateRow[]>('/platform/catalog/candidates', { token }),
        apiRequest<VerifiedPackRow[]>('/platform/catalog/packs', { token }),
      ]);
      setProviders(provRes.providers);
      setCandidates(candRes);
      setPacks(packRes);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load global catalog');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const onSubmitCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError(null);
    try {
      await apiRequest('/platform/catalog/candidates', {
        method: 'POST',
        token,
        body: {
          sourceName,
          sourceRecordId,
          brandName,
          manufacturerName,
          dosageForm,
          route: 'Oral',
          releaseCharacteristic,
          scheduleClass,
          ingredients: [
            {
              innName,
              ...(saltName.trim() ? { saltName: saltName.trim() } : {}),
              strengthValue: Number(strengthValue),
              strengthUnit,
              ...(therapeuticClass.trim() ? { therapeuticClass: therapeuticClass.trim() } : {}),
            },
          ],
        },
      });
      setShowSubmit(false);
      setSourceRecordId('');
      setBrandName('');
      setInnName('');
      setStrengthValue('');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Submission failed');
    }
  };

  const onReview = async (id: string, decision: 'APPROVE' | 'REJECT') => {
    if (!token) return;
    try {
      await apiRequest(`/platform/catalog/candidates/${id}/review`, {
        method: 'POST',
        token,
        body: { decision },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Review failed');
    }
  };

  const toggleBan = async (pack: VerifiedPackRow) => {
    if (!token) return;
    try {
      await apiRequest(`/platform/catalog/products/${pack.productId}/regulatory`, {
        method: 'PATCH',
        token,
        body: {
          isBanned: !pack.isBanned,
          banNotificationRef: !pack.isBanned ? 'CDSCO Regulatory Notice' : undefined,
        },
      });
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Regulatory update failed');
    }
  };

  const canCurate = user?.role === 'SUPER_ADMIN' || user?.role === 'CATALOG_CURATOR';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Global Medicine Catalog & Ingestion</h1>
          <p className="text-sm text-slate-500">
            Independent canonical medicine master with provenance tracking and mandatory human curator approval.
          </p>
        </div>
        {canCurate ? (
          <Button onClick={() => setShowSubmit((v) => !v)}>
            <Plus className="h-4 w-4" /> Submit Verified Source Record
          </Button>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}

      <div className="grid gap-4 md:grid-cols-3">
        {providers.map((p) => (
          <Card key={p.id}>
            <div className="flex items-center justify-between">
              <div className="text-sm font-semibold">{p.name}</div>
              <Badge tone={p.status === 'READY' || p.status === 'CONFIGURED' ? 'success' : 'warning'}>
                {p.status}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-slate-500">{p.notes}</p>
          </Card>
        ))}
      </div>

      {showSubmit ? (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Submit Source Candidate for Curation Queue</h2>
          <form onSubmit={onSubmitCandidate} className="grid gap-3 md:grid-cols-4">
            <Select value={sourceName} onChange={(e) => setSourceName(e.target.value)}>
              <option value="CDSCO">CDSCO Official</option>
              <option value="NPPA">NPPA / NLEM</option>
              <option value="MANUAL_CURATION">Manual Pack Insert</option>
              <option value="DRUGSETU">DrugSetu</option>
            </Select>
            <Input placeholder="Source Record ID *" required value={sourceRecordId} onChange={(e) => setSourceRecordId(e.target.value)} />
            <Input placeholder="Brand Name *" required value={brandName} onChange={(e) => setBrandName(e.target.value)} />
            <Input placeholder="Manufacturer Name *" required value={manufacturerName} onChange={(e) => setManufacturerName(e.target.value)} />
            <Input placeholder="Active Ingredient (INN) *" required value={innName} onChange={(e) => setInnName(e.target.value)} />
            <Input placeholder="Salt Form (optional)" value={saltName} onChange={(e) => setSaltName(e.target.value)} />
            <Input type="number" step="0.01" placeholder="Strength *" required value={strengthValue} onChange={(e) => setStrengthValue(e.target.value)} />
            <Input placeholder="Unit (mg/mcg/ml)" required value={strengthUnit} onChange={(e) => setStrengthUnit(e.target.value)} />
            <Input placeholder="Dosage Form" required value={dosageForm} onChange={(e) => setDosageForm(e.target.value)} />
            <Select value={releaseCharacteristic} onChange={(e) => setReleaseCharacteristic(e.target.value)}>
              <option value="IR">IR (Immediate Release)</option>
              <option value="SR">SR (Sustained Release)</option>
              <option value="XR">XR / ER</option>
              <option value="DR">DR (Delayed / Enteric)</option>
            </Select>
            <Select value={scheduleClass} onChange={(e) => setScheduleClass(e.target.value)}>
              <option value="OTC">OTC</option>
              <option value="H">Schedule H</option>
              <option value="H1">Schedule H1</option>
              <option value="X">Schedule X</option>
              <option value="C_C1">Schedule C/C1</option>
              <option value="NDPS">NDPS</option>
            </Select>
            <Input placeholder="Therapeutic Class (e.g. Analgesic)" value={therapeuticClass} onChange={(e) => setTherapeuticClass(e.target.value)} />
            <div className="md:col-span-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowSubmit(false)}>Cancel</Button>
              <Button type="submit">Submit to Queue</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-3 text-base font-semibold">Ingestion Verification Queue ({candidates.length})</h2>
        {loading ? (
          <LoadingState />
        ) : candidates.length === 0 ? (
          <EmptyState title="Queue is empty" description="Submit official CDSCO/NPPA/licensed records for curator review." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Brand</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Duplicate Check</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Curator Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {candidates.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-semibold">{c.brandName}</td>
                    <td className="py-2.5 pr-4">{c.sourceName} · <span className="font-mono">{c.sourceRecordId}</span></td>
                    <td className="py-2.5 pr-4">
                      {c.duplicateProductId ? <Badge tone="warning">Possible Duplicate</Badge> : <Badge tone="neutral">New</Badge>}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge tone={c.status === 'APPROVED' ? 'success' : c.status === 'REJECTED' ? 'danger' : 'warning'}>
                        {c.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right space-x-1">
                      {c.status === 'PENDING_REVIEW' && canCurate ? (
                        <>
                          <Button size="sm" onClick={() => onReview(c.id, 'APPROVE')}><Check className="h-3.5 w-3.5" /> Approve</Button>
                          <Button size="sm" variant="danger" onClick={() => onReview(c.id, 'REJECT')}><X className="h-3.5 w-3.5" /></Button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="mb-3 text-base font-semibold">Verified Global Catalog Packs ({packs.length})</h2>
        {packs.length === 0 ? (
          <EmptyState title="No verified global packs yet" description="Approve candidates above to populate the verified catalog." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Brand</th>
                  <th className="py-2 pr-4">Composition</th>
                  <th className="py-2 pr-4">Form / Release</th>
                  <th className="py-2 pr-4">Manufacturer</th>
                  <th className="py-2 pr-4">Regulatory</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {packs.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-4 font-semibold">{p.brandName} ({p.packLabel})</td>
                    <td className="py-2.5 pr-4">{p.compositionSummary}</td>
                    <td className="py-2.5 pr-4">{p.dosageForm} · {p.releaseCharacteristic}</td>
                    <td className="py-2.5 pr-4">{p.manufacturerName}</td>
                    <td className="py-2.5 pr-4 space-x-1">
                      <Badge tone="info">Sch {p.scheduleClass}</Badge>
                      {p.isBanned ? <Badge tone="danger">BANNED</Badge> : null}
                    </td>
                    <td className="py-2.5 text-right">
                      {canCurate ? (
                        <Button size="sm" variant={p.isBanned ? 'outline' : 'danger'} onClick={() => toggleBan(p)}>
                          {p.isBanned ? 'Lift Ban' : 'Flag Banned'}
                        </Button>
                      ) : null}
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
