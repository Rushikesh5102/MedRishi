import Link from 'next/link';
import { Building2, Lock, Pill, ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import { Badge, Card } from '@medrishi/ui';
import { BRANDING } from '@/config/branding';

export default function PublicAboutPage() {
  const pillars = [
    {
      icon: WifiOff,
      title: 'Offline-Resilient POS',
      desc: 'Counter billing continues seamlessly via IndexedDB local snapshot & outbox sync even when internet drops.',
    },
    {
      icon: Lock,
      title: 'Zero Cross-Pharmacy Leakage',
      desc: 'Every pharmacy runs in strict isolation via PostgreSQL Row-Level Security (FORCE RLS) and separate JWT domains.',
    },
    {
      icon: Pill,
      title: '4-Category Medicine Intelligence',
      desc: 'Exact composition matching via SHA-256 salt normalization — separating exact equivalents from therapeutic alternatives.',
    },
    {
      icon: ShieldCheck,
      title: 'Indian Pharmacy Compliance Foundation',
      desc: 'Built-in Form 20/21/20F/NDPS licence gating, Schedule H1/X/NDPS registers, MRP caps, and CGST/SGST/IGST accounting.',
    },
    {
      icon: Sparkles,
      title: 'Human-in-the-Loop OCR & AI',
      desc: 'Structured invoice parsing & local deterministic AI assistant that always flag uncertainty before modifying records.',
    },
    {
      icon: Building2,
      title: 'Multi-Branch Ready',
      desc: 'Unified stock transfers, branch-scoped staff permissions, and consolidated P&L / Balance Sheet reporting.',
    },
  ];

  return (
    <div className="space-y-10">
      <div className="max-w-3xl space-y-3">
        <Badge tone="info">About {BRANDING.productName}</Badge>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Modern Pharmacy Operating System Built for India
        </h1>
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base">
          <strong>{BRANDING.fullAttribution}</strong> combines high-speed counter billing, FEFO batch &amp; expiry control,
          double-entry GST accounting, verified medicine intelligence, and strict multi-tenant security — engineered so
          independent stores and growing chains never rely on spreadsheets or fragile desktop backups.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {pillars.map((p) => {
          const Icon = p.icon;
          return (
            <Card key={p.title} className="space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="text-base font-semibold">{p.title}</h2>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">{p.desc}</p>
            </Card>
          );
        })}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 border-teal-200 bg-teal-50/50 dark:border-teal-900 dark:bg-teal-950/30">
        <div>
          <h2 className="text-lg font-semibold">Ready to compare plans?</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            See how MedRishi pricing compares directly with Marg Cloud, eVitalRx, SWIL &amp; GoFrugal.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/public/pricing"
            className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            View Competitive Pricing →
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            Sign In
          </Link>
        </div>
      </Card>
    </div>
  );
}
