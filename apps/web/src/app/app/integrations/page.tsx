'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, ErrorState, Input, LoadingState } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

interface EmailConfigDto {
  branchId: string;
  forwardingAddress: string;
  allowedSenderDomains: string[];
  gmailConnectedEmail: string | null;
  gmailOAuthConfigured: boolean;
  gmailStatus: string;
  requiredGmailScope: string;
}

interface WhatsAppStatusDto {
  provider: string;
  status: string;
  notes: string;
}

export default function PharmacyIntegrationsPage() {
  const { token, activeBranchId } = useTenantAuth();
  const [emailCfg, setEmailCfg] = useState<EmailConfigDto | null>(null);
  const [waStatus, setWaStatus] = useState<WhatsAppStatusDto | null>(null);
  const [domainsInput, setDomainsInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const [emRes, waRes] = await Promise.all([
        apiRequest<EmailConfigDto>('/app/integrations/email', { token, branchId: activeBranchId }),
        apiRequest<WhatsAppStatusDto>('/app/integrations/whatsapp/status', { token }),
      ]);
      setEmailCfg(emRes);
      setWaStatus(waRes);
      setDomainsInput(emRes.allowedSenderDomains.join(', '));
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to load integrations');
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const saveDomains = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      const list = domainsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiRequest('/app/integrations/email/forwarding', {
        method: 'PATCH',
        token,
        branchId: activeBranchId,
        body: { allowedSenderDomains: list },
      });
      setMsg('Allowed distributor sender domains updated.');
      await load();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Update failed');
    }
  };

  const connectGmail = async () => {
    if (!token || !activeBranchId) return;
    setError(null);
    try {
      const res = await apiRequest<{ oauthUrl: string }>('/app/integrations/gmail/oauth-url', {
        token,
        branchId: activeBranchId,
      });
      window.location.href = res.oauthUrl;
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Gmail OAuth unavailable');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Email, Gmail & WhatsApp Integrations</h1>
        <p className="text-sm text-slate-500">
          Stage 1 Invoice Forwarding (zero-CASA), Stage 2 Gmail OAuth (restricted scope), and DPDP-gated WhatsApp Cloud API.
        </p>
      </div>

      {error ? <ErrorState message={error} onRetry={load} /> : null}
      {msg ? (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-medium text-teal-800">
          {msg}
        </div>
      ) : null}

      {emailCfg ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Stage 1: Dedicated Invoice-Forwarding Email</h2>
            <Badge tone="success">Active</Badge>
          </div>
          <div className="rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">
            {emailCfg.forwardingAddress}
          </div>
          <form onSubmit={saveDomains} className="flex flex-wrap gap-3">
            <Input
              className="flex-1"
              placeholder="Allowed distributor domains (comma-separated, e.g. keimed.in, enterodistribution.com)"
              value={domainsInput}
              onChange={(e) => setDomainsInput(e.target.value)}
            />
            <Button type="submit" size="sm">Save Allowed Domains</Button>
          </form>
        </Card>
      ) : null}

      {emailCfg ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Stage 2: Official Gmail OAuth ({emailCfg.requiredGmailScope})</h2>
            <Badge tone={emailCfg.gmailOAuthConfigured ? 'info' : 'warning'}>{emailCfg.gmailStatus}</Badge>
          </div>
          <p className="text-xs text-slate-500">
            Requests minimal read-only scope (`gmail.readonly`) and requires Google Restricted Scope + CASA assessment in production.
          </p>
          <Button size="sm" variant="outline" onClick={connectGmail}>
            Connect Gmail OAuth
          </Button>
        </Card>
      ) : null}

      {waStatus ? (
        <Card className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">WhatsApp Business Cloud API (DPDP Consent-Gated)</h2>
            <Badge tone={waStatus.status === 'CONFIGURED' ? 'success' : 'warning'}>{waStatus.status}</Badge>
          </div>
          <p className="text-xs text-slate-500">{waStatus.notes}</p>
        </Card>
      ) : null}
    </div>
  );
}
