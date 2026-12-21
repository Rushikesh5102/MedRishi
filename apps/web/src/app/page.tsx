import Link from 'next/link';
import { Building2, ShieldCheck, Globe, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Badge, Card } from '@medrishi/ui';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col justify-center px-6 py-16">
      <div className="mb-10 max-w-3xl">
        <Badge tone="info" className="mb-3">
          v1.0.0-rc.1 — Unified Three-Portal Ecosystem
        </Badge>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 dark:text-white">
          MedRishi Platform
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
          Multi-tenant Pharmacy Management & Medicine Intelligence Operating System. Select an
          isolated application boundary to continue.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="rounded-lg bg-teal-50 p-2.5 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
                <Building2 className="h-5 w-5" />
              </div>
              <Badge tone="success">Operational</Badge>
            </div>
            <h2 className="text-lg font-semibold">Pharmacy Administration</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Tenant-isolated portal for pharmacy owners, pharmacists, branch managers, and staff.
              Enforces branch-scoped RBAC and PostgreSQL Row-Level Security.
            </p>
          </div>
          <Link
            href="/app/login"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal-600 hover:text-teal-700"
          >
            Open Pharmacy Portal <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="rounded-lg bg-slate-100 p-2.5 text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <Badge tone="success">Operational</Badge>
            </div>
            <h2 className="text-lg font-semibold">Developer Control Center</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Platform-level administration with independent authentication, tenant provisioning,
              system health, and platform audit logs. Zero access to private pharmacy PII.
            </p>
          </div>
          <Link
            href="/platform/login"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-900 hover:text-teal-700 dark:text-slate-100"
          >
            Open Control Center <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>

        <Card className="flex flex-col justify-between">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="rounded-lg bg-amber-50 p-2.5 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                <Globe className="h-5 w-5" />
              </div>
              <Badge tone="success">Operational</Badge>
            </div>
            <h2 className="text-lg font-semibold">Public Medicine Portal</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Unauthenticated SEO medicine, salt composition, comparison, NPPA/MRP reference, and
              educational safety portal. Strictly isolated from private pharmacy data.
            </p>
          </div>
          <Link
            href="/public"
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-amber-700 hover:text-amber-800 dark:text-amber-300"
          >
            Open Public Portal <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>
    </main>
  );
}
