import Link from 'next/link';
import type { Metadata } from 'next';
import { Card } from '@medrishi/ui';
import { BRANDING } from '@/config/branding';

export const metadata: Metadata = {
  title: 'Copyright & Intellectual Property — MedRishi',
  description: 'Copyright, attribution, and third-party licensing notice for MedRishi by Rushimuni Technologies.',
};

export default function CopyrightPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Copyright &amp; Intellectual Property Notice</h1>
          <p className="mt-1 text-xs text-slate-500">{BRANDING.fullAttribution} · {BRANDING.copyrightNotice}</p>
        </div>
        <Link href="/public/legal" className="text-xs font-medium text-teal-700 hover:underline">
          ← Legal &amp; Disclaimers
        </Link>
      </div>

      <Card className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Ownership of Original Software</h2>
          <p>
            {BRANDING.copyrightNotice} Original MedRishi software source code, interface design, documentation, and brand presentation are proprietary works of <strong>{BRANDING.copyrightHolder}</strong> (subject to verified ownership and applicable law).
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Pharmacy &amp; User Data Ownership</h2>
          <p>
            MedRishi does <strong>not</strong> claim ownership over customer data, prescriptions, supplier invoices, inventory, financial ledgers, or documents uploaded by pharmacy organizations.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Third-Party &amp; Public Data Exceptions</h2>
          <p>
            Open-source libraries remain governed by their respective licences (see <code>THIRD_PARTY_NOTICES.md</code>). Publicly available medicine facts and regulatory notifications remain subject to their respective authoritative sources (e.g., CDSCO, NPPA, NLEM) and applicable licences.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Trademark &amp; Infringement Reporting</h2>
          <p>
            Official trademark registration symbols (<code>®</code>) are not displayed unless registration is formally granted. Suspected copyright or IP infringement may be reported to <strong>{BRANDING.legalPlaceholders.legalEmail}</strong>.
          </p>
        </section>
      </Card>
    </main>
  );
}
