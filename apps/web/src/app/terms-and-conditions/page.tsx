import Link from 'next/link';
import type { Metadata } from 'next';
import { Badge, Card } from '@medrishi/ui';

export const metadata: Metadata = {
  title: 'Terms & Conditions — MedRishi',
  description: 'Draft Terms and Conditions governing use of MedRishi across public visitors, pharmacy organizations, employees, and platform operators.',
};

export default function TermsAndConditionsPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Badge tone="warning" className="mb-2">Draft v1.0-draft · Pending Legal Counsel Review</Badge>
          <h1 className="text-3xl font-bold tracking-tight">MedRishi Terms &amp; Conditions</h1>
          <p className="mt-1 text-xs text-slate-500">
            Effective Date: [EFFECTIVE_DATE] · Last Updated: 2026-12-21
          </p>
        </div>
        <Link href="/public/legal" className="text-xs font-medium text-teal-700 hover:underline">
          ← Legal &amp; Disclaimers
        </Link>
      </div>

      <Card className="space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">1. Acceptance &amp; Scope</h2>
          <p>
            These Terms govern access to MedRishi operated by <strong>[LEGAL_ENTITY_NAME]</strong> across the Public Portal, Pharmacy Administration Portal, and Developer Control Center. Acceptance of these Terms does not grant access to restricted portals without separate authorization.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">2. Pharmacy Responsibilities</h2>
          <p>
            MedRishi is a software platform and does not authorize anyone to operate a pharmacy or dispense medicines. Subscribing pharmacy organizations remain solely responsible for maintaining valid drug licences, employing registered pharmacists, verifying prescriptions, complying with Schedule H/H1/X/NDPS and GST laws, and managing employee access.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">3. Medical, AI &amp; OCR Disclaimers</h2>
          <p>
            Public medicine records, therapeutic alternatives, AI assistant responses, and OCR extractions are strictly informational and advisory. They do not diagnose conditions, prescribe medicines, or authorize substitution. Users must verify all extracted invoice values and pharmacists must verify prescriptions before dispensing.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">4. Acceptable Use</h2>
          <p>
            Users may not attempt unauthorized access, cross-tenant data access, credential sharing, scraping/abuse of public APIs, uploading malware, or circumventing security controls. Violations may result in immediate suspension and audit logging.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">5. Intellectual Property &amp; Data Ownership</h2>
          <p>
            MedRishi retains rights to its software platform and branding. Pharmacy organizations retain ownership of their business, inventory, customer, prescription, and uploaded document data, and may export supported records (e.g., CSV exports of batches, statutory registers, and trial balances).
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">6. Subscriptions, Availability &amp; Termination</h2>
          <p>
            Commercial subscription fees, billing cycles, taxes, and refund terms are governed by the applicable pilot or commercial order form (<strong>[COMMERCIAL_TERMS_REFERENCE]</strong>). Service may experience planned maintenance or external provider outages. Organizations may be suspended for non-payment, security risk, or legal requirements without silently deleting records.
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">7. Limitation of Liability &amp; Governing Law</h2>
          <p>
            To the maximum extent permitted by applicable law, MedRishi&apos;s liability is subject to the agreed commercial terms and does not exclude liability that cannot legally be excluded. These Terms are intended to be governed by the laws of <strong>India</strong>, subject to the competent courts at <strong>[JURISDICTION_CITY_STATE]</strong> (pending legal counsel confirmation).
          </p>
        </section>

        <section className="space-y-1.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">8. Contact</h2>
          <p>
            Legal: <strong>[LEGAL_EMAIL]</strong> · Support: <strong>[SUPPORT_EMAIL]</strong> · Address: <strong>[REGISTERED_ADDRESS]</strong>.
          </p>
        </section>
      </Card>
    </main>
  );
}
