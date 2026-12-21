'use client';

import React, { useEffect, useState } from 'react';
import { Badge, Card, LoadingState } from '@medrishi/ui';
import { apiRequest } from '@/lib/api';

interface SafetyNoticeResponse {
  notices: Array<{
    id: string;
    entityType: string;
    title: string;
    content: string;
    sourceName: string;
    publishedAt: string;
  }>;
  bannedProducts: Array<{
    productId: string;
    brandName: string;
    compositionSummary: string;
    manufacturerName: string;
    banNotificationRef: string | null;
  }>;
  faqs: Array<{ question: string; answer: string }>;
}

export default function PublicSafetyNoticesPage() {
  const [data, setData] = useState<SafetyNoticeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<SafetyNoticeResponse>('/public/safety-notices')
      .then(setData)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Loading official safety notices and FAQs..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Official Safety Notices &amp; FAQs</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          CDSCO, NPPA, and Pharmacy Practice Regulations notices, banned formulation alerts, and public FAQs.
        </p>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Regulatory Notices</h2>
        {data?.notices.map((n) => (
          <Card key={n.id} className="p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm">{n.title}</span>
              <Badge tone="info">{n.sourceName}</Badge>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">{n.content}</p>
          </Card>
        ))}
      </div>

      {data && data.bannedProducts.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold text-rose-700">Flagged / Banned Formulations</h2>
          {data.bannedProducts.map((b) => (
            <Card key={b.productId} className="p-4 border-rose-200">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{b.brandName}</span>
                <Badge tone="danger">BANNED</Badge>
              </div>
              <div className="mt-1 text-xs text-slate-600">
                {b.compositionSummary} • {b.manufacturerName} • Ref: {b.banNotificationRef ?? 'CDSCO Gazette'}
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-lg font-semibold">Frequently Asked Questions</h2>
        {data?.faqs.map((f) => (
          <Card key={f.question} className="p-4 space-y-1">
            <div className="text-sm font-semibold">{f.question}</div>
            <p className="text-xs text-slate-600 dark:text-slate-400">{f.answer}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
