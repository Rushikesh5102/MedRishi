'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp } from 'lucide-react';
import type { ExtractedInvoiceLineItem } from '@medrishi/types';
import { Badge, Button, Card, EmptyState, ErrorState, Input, LoadingState, Select } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface DocumentJobDto {
  id: string;
  documentType: string;
  sourceChannel: string;
  fileName: string;
  status: string;
  ocrEngine: string | null;
  overallConfidence: number | null;
  extractedJson: { items?: ExtractedInvoiceLineItem[] };
  warningsJson: string[];
  approvedGrnId: string | null;
  createdAt: string;
}

interface SupplierDto {
  id: string;
  name: string;
}

interface MedicineDto {
  id: string;
  brandName: string;
}

export default function PharmacyDocumentsPage() {
  const { token, activeBranchId, hasPermission } = useTenantAuth();
  const [jobs, setJobs] = useState<DocumentJobDto[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierDto[]>([]);
  const [medicines, setMedicines] = useState<MedicineDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<DocumentJobDto | null>(null);
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [draftItems, setDraftItems] = useState<ExtractedInvoiceLineItem[]>([]);

  const load = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const [jobRes, supRes, medRes] = await Promise.all([
        apiRequest<DocumentJobDto[]>('/app/documents/jobs', { token, branchId: activeBranchId }),
        apiRequest<SupplierDto[]>('/app/suppliers', { token }),
        apiRequest<MedicineDto[]>('/app/medicines', { token, branchId: activeBranchId }),
      ]);
      setJobs(jobRes);
      setSuppliers(supRes);
      setMedicines(medRes);
      if (supRes[0] && !supplierId) setSupplierId(supRes[0].id);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load document jobs');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId, supplierId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !token || !activeBranchId) return;
    setError(null);
    setStatusMsg(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const b64 = String(reader.result ?? '').split(',')[1] ?? '';
      try {
        const job = await apiRequest<DocumentJobDto>('/app/documents/ingest', {
          method: 'POST',
          token,
          branchId: activeBranchId,
          body: {
            documentType: 'PURCHASE_INVOICE',
            fileName: file.name,
            mimeType: file.type || 'text/csv',
            contentBase64: b64,
          },
        });
        setStatusMsg(`Ingested ${file.name} (${job.ocrEngine}). Review extracted lines before posting GRN.`);
        await load();
      } catch (err) {
        setError(err instanceof ApiClientError ? err.message : 'Document ingestion failed');
      }
    };
    reader.readAsDataURL(file);
  };

  const openReview = (job: DocumentJobDto) => {
    setSelectedJob(job);
    setDraftItems(job.extractedJson?.items ?? []);
    setInvoiceNo(`DOC-${job.id.slice(0, 6).toUpperCase()}`);
  };

  const approveToGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId || !selectedJob) return;
    setError(null);
    try {
      await apiRequest(`/app/documents/jobs/${selectedJob.id}/approve-to-grn`, {
        method: 'POST',
        token,
        branchId: activeBranchId,
        body: {
          supplierId,
          supplierInvoiceNo: invoiceNo,
          supplierInvoiceDate: invoiceDate,
          items: draftItems,
        },
      });
      setSelectedJob(null);
      setStatusMsg('Document approved and posted into Inventory & Accounting via GRN.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Approval failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Document Intelligence & Pending GRN Drafts</h1>
          <p className="text-sm text-slate-500">
            Upload distributor invoices (CSV natively; PDF/Images via Python PaddleOCR sidecar). Human approval is mandatory before stock updates.
          </p>
        </div>
        {hasPermission('purchase.create') ? (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
            <FileUp className="h-4 w-4" />
            <span>Upload Invoice</span>
            <input type="file" accept=".csv,.xlsx,.pdf,.png,.jpg,.jpeg" className="hidden" onChange={handleFileUpload} />
          </label>
        ) : null}
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {statusMsg ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
          {statusMsg}
        </div>
      ) : null}

      {selectedJob ? (
        <Card className="space-y-4 border-teal-500">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Verify Extracted Invoice: {selectedJob.fileName}</h2>
            <Button size="sm" variant="outline" onClick={() => setSelectedJob(null)}>Cancel</Button>
          </div>
          {selectedJob.warningsJson.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              {selectedJob.warningsJson.map((w, i) => (
                <div key={i}>• {w}</div>
              ))}
            </div>
          ) : null}

          <form onSubmit={approveToGrn} className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
                <option value="">Select Supplier...</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
              <Input placeholder="Supplier Invoice No *" required value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
              <Input type="date" required value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
            </div>

            <div className="space-y-2">
              {draftItems.map((item, idx) => (
                <div
                  key={idx}
                  className={`grid gap-2 rounded-lg border p-3 text-xs md:grid-cols-6 ${
                    item.confidence < 0.85 || !item.mathValid || !item.matchedTenantMedicineId
                      ? 'border-amber-400 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="md:col-span-2">
                    <div className="font-semibold">{item.rawMedicineName} (Conf: {Math.round(item.confidence * 100)}%)</div>
                    <Select
                      className="mt-1 h-8 text-xs"
                      value={item.matchedTenantMedicineId ?? ''}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, matchedTenantMedicineId: e.target.value || null } : x)),
                        )
                      }
                      required
                    >
                      <option value="">Map to Medicine Master...</option>
                      {medicines.map((m) => <option key={m.id} value={m.id}>{m.brandName}</option>)}
                    </Select>
                  </div>
                  <Input
                    value={item.batchNumber}
                    onChange={(e) =>
                      setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, batchNumber: e.target.value } : x)))
                    }
                    placeholder="Batch"
                    className="h-8 text-xs"
                  />
                  <Input
                    type="date"
                    value={item.expiryDate}
                    onChange={(e) =>
                      setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, expiryDate: e.target.value } : x)))
                    }
                    className="h-8 text-xs"
                  />
                  <Input
                    type="number"
                    value={item.billedQtyUnits}
                    onChange={(e) =>
                      setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, billedQtyUnits: Number(e.target.value) } : x)))
                    }
                    className="h-8 text-xs"
                  />
                  <Input
                    type="number"
                    step="0.01"
                    value={item.mrpPerUnit}
                    onChange={(e) =>
                      setDraftItems((prev) => prev.map((x, i) => (i === idx ? { ...x, mrpPerUnit: Number(e.target.value) } : x)))
                    }
                    className="h-8 text-xs"
                  />
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button type="submit">Approve & Post to GRN</Button>
            </div>
          </form>
        </Card>
      ) : null}

      <Card>
        {loading ? (
          <LoadingState />
        ) : jobs.length === 0 ? (
          <EmptyState title="No ingested documents" description="Upload a distributor CSV invoice or forward an invoice email to generate a Pending GRN Draft." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-4">File</th>
                  <th className="py-2 pr-4">Channel / Engine</th>
                  <th className="py-2 pr-4">Warnings</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="py-2.5 pr-4 font-medium">{j.fileName}</td>
                    <td className="py-2.5 pr-4">{j.sourceChannel} · {j.ocrEngine ?? '—'}</td>
                    <td className="py-2.5 pr-4">
                      {j.warningsJson.length > 0 ? (
                        <Badge tone="warning"><AlertTriangle className="mr-1 h-3 w-3" /> {j.warningsJson.length} warning(s)</Badge>
                      ) : (
                        <Badge tone="success"><CheckCircle2 className="mr-1 h-3 w-3" /> Clean</Badge>
                      )}
                    </td>
                    <td className="py-2.5 pr-4"><Badge tone={j.status === 'APPROVED_TO_GRN' ? 'success' : 'warning'}>{j.status}</Badge></td>
                    <td className="py-2.5 text-right">
                      {j.status === 'NEEDS_REVIEW' && hasPermission('purchase.approve') ? (
                        <Button size="sm" onClick={() => openReview(j)}>Review & Approve</Button>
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
