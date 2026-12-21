'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check } from 'lucide-react';
import { Badge, Card } from '@medrishi/ui';

const PLANS = [
  {
    code: 'STARTER',
    name: 'Starter',
    highlight: false,
    monthly: 499,
    annual: 4999,
    summary: 'Independent single-counter pharmacy moving off spreadsheets or legacy desktop tools.',
    features: [
      '1 Branch · Up to 3 staff credentials',
      'Offline-capable POS & 80mm/A4 GST printing',
      'FEFO batch & expiry alerts (60-day warning)',
      'Schedule H1 / X / NDPS registers',
      'Suppliers, PO → GRN & Purchase Returns',
      'Trial Balance & HSN GST summaries',
      '₹0 upfront license fee',
    ],
  },
  {
    code: 'GROWTH',
    name: 'Growth',
    highlight: true,
    monthly: 999,
    annual: 9999,
    summary: 'High-volume store needing OCR drafts, prescription checks & profit analytics.',
    features: [
      'Up to 3 Branches · Up to 15 staff credentials',
      'Everything in Starter',
      'OCR invoice draft extraction & duplicate blocking',
      'Prescription safety checks & pharmacist sign-off',
      '4-Category Medicine Intelligence & comparison',
      'Live P&L, Balance Sheet & Journal Entries',
      'Smart Stock BI & Local AI Assistant',
    ],
  },
  {
    code: 'CHAIN',
    name: 'Chain',
    highlight: false,
    monthly: 2499,
    annual: 24999,
    summary: 'Growing multi-branch pharmacy business needing central oversight & migration.',
    features: [
      'Up to 15 Branches · Unlimited role-scoped staff',
      'Everything in Growth',
      'Inter-branch stock transfers & consolidation',
      'Custom per-credential GRANT/DENY overrides',
      'Legacy ERP migration agent staging & rollback',
      'Priority onboarding & support',
    ],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    highlight: false,
    monthly: null,
    annual: null,
    summary: 'Regional chains needing dedicated infrastructure, KMS backup keys & custom SLAs.',
    features: [
      '15+ Branches · Custom terminal limits',
      'Dedicated DB / KMS-managed encrypted backups',
      'Custom ERP & GSP/e-Invoice integration advisory',
      'Dedicated engineering SLA & rollout support',
    ],
  },
];

const MARKET_COMPARISON = [
  { vendor: 'MedRishi Starter (Proposed)', type: 'Cloud + Offline POS', upfront: '₹0', yearly: '₹4,999 / yr', users: 'Up to 3 users' },
  { vendor: 'MedRishi Growth (Proposed)', type: 'Cloud + Offline POS + AI/OCR', upfront: '₹0', yearly: '₹9,999 / yr', users: 'Up to 15 users / 3 branches' },
  { vendor: 'eVitalRx', type: 'Cloud SaaS', upfront: '₹0', yearly: '~₹7,500 – ₹50,000 / yr', users: 'Varies by tier' },
  { vendor: 'Marg ERP (Basic Cloud)', type: 'Cloud-Hosted Desktop', upfront: 'Bundled', yearly: '~₹17,800+ / yr', users: 'Up to 2 users' },
  { vendor: 'Marg ERP (Desktop Basic)', type: 'Desktop License + ARC', upfront: '~₹10,300', yearly: '~₹3,990 / yr ARC', users: '1 full user' },
  { vendor: 'SWIL (SwilERP Cloud)', type: 'Cloud SaaS', upfront: '₹0', yearly: '~₹12,000 / user / yr', users: '~₹1,000/user/mo' },
  { vendor: 'SWIL (RetailGraph Desktop)', type: 'Desktop License + AMC', upfront: '~₹12,000+', yearly: '~₹4,000 / yr AMC', users: 'Base single setup' },
  { vendor: 'GoFrugal (Entry POS)', type: 'POS / Cloud / Desktop', upfront: '~₹12,000 – ₹15,000', yearly: 'Renewal / AMC extra', users: 'Entry license' },
];

export default function PublicPricingPage() {
  const [annual, setAnnual] = useState(true);

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <Badge tone="info" className="mb-2">Market-Researched Launch Pricing</Badge>
          <h1 className="text-3xl font-bold tracking-tight">Transparent Plans Built for Indian Pharmacies</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Zero upfront desktop license fees. Proposed launch rates below are benchmarked against published Indian pharmacy software prices (GST excluded; final commercial terms confirmed during pilot).
          </p>
        </div>

        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`rounded-lg px-3.5 py-1.5 transition ${!annual ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`rounded-lg px-3.5 py-1.5 transition ${annual ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
          >
            Annual (Save ~17%)
          </button>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((plan) => (
          <Card
            key={plan.code}
            className={`flex flex-col justify-between ${
              plan.highlight ? 'border-2 border-teal-600 shadow-md dark:border-teal-500' : ''
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                <Badge tone={plan.highlight ? 'success' : 'info'}>
                  {plan.highlight ? 'Best Value' : plan.code}
                </Badge>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{plan.summary}</p>
              <div className="mt-5">
                {plan.monthly !== null && plan.annual !== null ? (
                  <>
                    <div className="text-3xl font-bold tracking-tight">
                      ₹{annual ? plan.annual.toLocaleString('en-IN') : plan.monthly.toLocaleString('en-IN')}
                      <span className="text-xs font-normal text-slate-500"> / {annual ? 'year' : 'month'}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                      {annual ? `≈ ₹${Math.round(plan.annual / 12)}/mo · ₹${Math.round(plan.annual / 365)}/day` : 'Billed monthly · ₹0 setup'}
                    </div>
                  </>
                ) : (
                  <div className="text-2xl font-bold tracking-tight text-teal-700 dark:text-teal-400">Custom</div>
                )}
              </div>
              <ul className="mt-5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              href="/"
              className={`mt-6 inline-flex justify-center rounded-lg px-3 py-2 text-xs font-semibold transition ${
                plan.highlight
                  ? 'bg-teal-600 text-white hover:bg-teal-700'
                  : 'border border-teal-600 text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950'
              }`}
            >
              Start With {plan.name}
            </Link>
          </Card>
        ))}
      </div>

      <Card className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Indian Pharmacy Software Market Comparison</h2>
          <p className="text-xs text-slate-500">
            Publicly listed vendor pricing benchmarks gathered from vendor websites and authorized resellers (excludes 18% GST and optional hardware). Vendor quotes may vary by region and partner.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 uppercase text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2 pr-4">Software</th>
                <th className="py-2 pr-4">Model</th>
                <th className="py-2 pr-4">Upfront License</th>
                <th className="py-2 pr-4">Recurring / Yearly</th>
                <th className="py-2">Users Included</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {MARKET_COMPARISON.map((row) => {
                const isMedRishi = row.vendor.startsWith('MedRishi');
                return (
                  <tr key={row.vendor} className={isMedRishi ? 'bg-teal-50/60 font-semibold dark:bg-teal-950/30' : ''}>
                    <td className="py-2.5 pr-4">{row.vendor}</td>
                    <td className="py-2.5 pr-4">{row.type}</td>
                    <td className="py-2.5 pr-4 font-mono">{row.upfront}</td>
                    <td className="py-2.5 pr-4 font-mono">{row.yearly}</td>
                    <td className="py-2.5">{row.users}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
