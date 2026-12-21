import Link from 'next/link';
import { Badge, Card } from '@medrishi/ui';

const PLANS = [
  {
    code: 'STARTER',
    name: 'Starter',
    summary: 'Single independent pharmacy counter with core POS, inventory, and GST.',
    features: ['1 Branch', 'Up to 3 staff accounts', 'POS & offline IndexedDB sync', 'FEFO batches & expiry alerts', 'Trial balance & HSN GST'],
  },
  {
    code: 'GROWTH',
    name: 'Growth',
    summary: 'Busy pharmacy adding OCR invoice drafts, Rx checks, and AI assistant.',
    features: ['Up to 3 Branches', 'Up to 15 staff accounts', 'Document OCR drafts & Rx verification', '4-Category Medicine Intelligence', 'Smart Stock BI & P&L / Balance Sheet'],
  },
  {
    code: 'CHAIN',
    name: 'Chain',
    summary: 'Multi-branch pharmacy operations with transfers, migration & centralized oversight.',
    features: ['Up to 15 Branches', 'Unlimited role-scoped staff', 'Inter-branch transfers & consolidation', 'Migration agent staging & reconciliation', 'Dedicated onboarding support'],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    summary: 'Custom regional chains requiring dedicated SLAs, SSO, and bespoke hosting.',
    features: ['Custom branch & user limits', 'Dedicated DB / KMS backup encryption', 'Custom ERP integration advisory', 'Priority engineering SLA'],
  },
];

export default function PublicPricingPage() {
  return (
    <div className="space-y-8">
      <div>
        <Badge tone="info" className="mb-2">Subscription Plans</Badge>
        <h1 className="text-3xl font-bold tracking-tight">Plans Built for Indian Pharmacies</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          Commercial pricing is finalized per deployment during controlled pilot onboarding. Select a tier below to request a pilot evaluation.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {PLANS.map((plan) => (
          <Card key={plan.code} className="flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold">{plan.name}</h2>
                <Badge tone="info">{plan.code}</Badge>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{plan.summary}</p>
              <div className="mt-4 text-sm font-semibold text-teal-700 dark:text-teal-400">Contact for Pilot Pricing</div>
              <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {plan.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
            </div>
            <Link
              href="/app/login"
              className="mt-6 inline-flex justify-center rounded-lg border border-teal-600 px-3 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950"
            >
              Open Pharmacy Portal
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}
