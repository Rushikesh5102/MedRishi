'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, DatabaseBackup, KeyRound, RotateCcw } from 'lucide-react';
import type {
  LegacyErpType,
  MigrationExtractionMethod,
  MigrationReconciliationReport,
} from '@medrishi/types';
import { Badge, Button, Card, EmptyState, LoadingState, Select } from '@medrishi/ui';
import { useTenantAuth } from '@/components/pharmacy-shell';
import { apiRequest } from '@/lib/api';

interface PairingResult {
  sessionId: string;
  pairingCode: string;
  expiresAt: string;
  sourceSoftware: LegacyErpType;
  extractionMethod: MigrationExtractionMethod;
}

export default function DataMigrationPage() {
  const { token, activeBranchId } = useTenantAuth();
  const [sourceSoftware, setSourceSoftware] = useState<LegacyErpType>('MARG_ERP');
  const [extractionMethod, setExtractionMethod] =
    useState<MigrationExtractionMethod>('DIRECT_DB_READONLY');
  const [pairing, setPairing] = useState<PairingResult | null>(null);
  const [sessions, setSessions] = useState<MigrationReconciliationReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<MigrationReconciliationReport[]>(
        `/app/branches/${activeBranchId}/migrations`,
        { token },
      );
      setSessions(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  async function generatePairingCode() {
    if (!token || !activeBranchId) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<PairingResult>(
        `/app/branches/${activeBranchId}/migrations/pairing-token`,
        {
          method: 'POST',
          token,
          body: { sourceSoftware, extractionMethod },
        },
      );
      setPairing(res);
      await loadSessions();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function handleCommit(sessionId: string) {
    if (!token || !activeBranchId) return;
    setBusyId(sessionId);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/app/branches/${activeBranchId}/migrations/${sessionId}/commit`, {
        method: 'POST',
        token,
      });
      setStatusMsg('Migration committed transactionally with opening stock ledger entries.');
      await loadSessions();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function handleRollback(sessionId: string) {
    if (!token || !activeBranchId) return;
    setBusyId(sessionId);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest(`/app/branches/${activeBranchId}/migrations/${sessionId}/rollback`, {
        method: 'POST',
        token,
      });
      setStatusMsg('Migration rolled back cleanly without modifying source ERP data.');
      await loadSessions();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
          Universal Data Migration Centre
        </h1>
        <p className="text-sm text-slate-500">
          INSTALL → DETECT → CONNECT → MIGRATE → VERIFY → START. Non-destructive read-only migration with reconciliation and one-click rollback.
        </p>
      </div>

      <Card className="p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="h-4 w-4 text-teal-600" />
          <span>Step 1: Pair Windows Migration Agent</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            value={sourceSoftware}
            onChange={(e) => setSourceSoftware(e.target.value as LegacyErpType)}
          >
            <option value="MARG_ERP">Marg ERP (.dbf / SQL Executor)</option>
            <option value="SWIL_RETAILGRAPH">SWIL / RetailGraph (SQL Server)</option>
            <option value="MEDISOFT">Medisoft India (SQLite / Firebird / Access)</option>
            <option value="GENERIC_SQL">Other SQL Database</option>
            <option value="CSV_EXCEL">CSV / Excel Export</option>
            <option value="VENDOR_EXPORT">Vendor-Assisted Backup</option>
          </Select>

          <Select
            value={extractionMethod}
            onChange={(e) => setExtractionMethod(e.target.value as MigrationExtractionMethod)}
          >
            <option value="DIRECT_DB_READONLY">Method 1: Direct Read-Only DB</option>
            <option value="DESKTOP_RPA_UIA">Method 2: Desktop UI Automation</option>
            <option value="SCREEN_OCR">Method 3: Screen & Grid OCR</option>
            <option value="DOCUMENT_EXTRACT">Method 4: Document / Report Extract</option>
            <option value="VENDOR_ASSISTED">Method 5: Vendor-Assisted Export</option>
          </Select>

          <Button onClick={() => void generatePairingCode()}>Generate Pairing Code</Button>
        </div>

        {pairing && (
          <div className="rounded-lg border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
            <div className="font-semibold">
              One-Time Pairing Code: <span className="font-mono text-base">{pairing.pairingCode}</span>
            </div>
            <div className="mt-1 text-xs">
              Expires at {new Date(pairing.expiresAt).toLocaleTimeString()}. Enter this code in the Windows Migration Agent to begin read-only encrypted staging.
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {statusMsg}
          </div>
        )}
      </Card>

      {loading ? (
        <LoadingState label="Loading migration sessions & reconciliation reports..." />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="No migration sessions yet"
          description="Generate a pairing code above to connect the Windows Migration Agent."
        />
      ) : (
        <div className="space-y-4">
          {sessions.map((s) => (
            <Card key={s.sessionId} className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <DatabaseBackup className="h-4 w-4 text-teal-600" />
                  <span className="text-sm font-semibold">
                    {s.sourceSoftware} ({s.extractionMethod})
                  </span>
                  <Badge
                    tone={
                      s.status === 'COMMITTED'
                        ? 'success'
                        : s.status === 'ROLLED_BACK'
                          ? 'warning'
                          : 'info'
                    }
                  >
                    {s.status}
                  </Badge>
                </div>
                <div className="text-xs text-slate-500">
                  Host: {s.agentHostname ?? 'Awaiting pairing'} • Checkpoint Chunk #{s.lastCheckpointChunkSeq}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Domain</th>
                      <th className="py-2 pr-3">Recovery Classification</th>
                      <th className="py-2 pr-3">Source Count</th>
                      <th className="py-2 pr-3">Staged Count</th>
                      <th className="py-2 pr-3">Imported Count</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {s.domains.map((d) => (
                      <tr key={d.domain}>
                        <td className="py-2 pr-3 font-medium">{d.domain}</td>
                        <td className="py-2 pr-3">
                          <Badge
                            tone={
                              d.classification === 'FULLY_RECOVERED'
                                ? 'success'
                                : d.classification === 'UNAVAILABLE'
                                  ? 'neutral'
                                  : 'warning'
                            }
                          >
                            {d.classification}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">{d.sourceCount}</td>
                        <td className="py-2 pr-3">{d.stagedCount}</td>
                        <td className="py-2 pr-3 font-semibold">{d.importedCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap gap-2">
                {(s.status === 'PREVIEW_READY' || s.status === 'STAGING') && (
                  <Button
                    onClick={() => void handleCommit(s.sessionId)}
                    disabled={busyId === s.sessionId}
                  >
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    Approve & Commit Migration
                  </Button>
                )}
                {s.status === 'COMMITTED' && (
                  <Button
                    variant="secondary"
                    onClick={() => void handleRollback(s.sessionId)}
                    disabled={busyId === s.sessionId}
                  >
                    <RotateCcw className="mr-1.5 h-4 w-4" />
                    One-Click Rollback
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
