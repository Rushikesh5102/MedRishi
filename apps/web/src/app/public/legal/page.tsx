import Link from 'next/link';
import { Card } from '@medrishi/ui';

export default function PublicLegalPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Legal Notices, Privacy &amp; Medical Disclaimer</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Informational disclosures for the MedRishi Public Portal. Final legal text is subject to independent Indian legal counsel sign-off prior to commercial launch.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/privacy-policy" className="rounded-lg border border-teal-600 px-3.5 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950">
            Read Privacy Policy →
          </Link>
          <Link href="/terms-and-conditions" className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
            Read Terms &amp; Conditions →
          </Link>
        </div>
      </div>

      <Card className="space-y-2">
        <h2 className="text-base font-semibold">Medical &amp; Non-Prescriptive Disclaimer</h2>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Information displayed on the MedRishi Public Portal is strictly educational and informational. It does not diagnose conditions, prescribe medicines, recommend self-medication, or authorize substitution of prescription medicines. Always consult a registered medical practitioner or registered pharmacist.
        </p>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-base font-semibold">Public Data Isolation &amp; Privacy</h2>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          The Public Portal queries strictly verified public catalogue records and educational monographs. It never exposes private pharmacy inventory, customer information, prescriptions, supplier records, or financial data.
        </p>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-base font-semibold">Regulatory Framework Notice</h2>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Pharmacies operating on MedRishi remain solely responsible for compliance with the Drugs and Cosmetics Act, 1940, Drugs Rules, 1945, Pharmacy Practice Regulations, 2015, NDPS Act, 1985, GST laws, and the Digital Personal Data Protection Act, 2023.
        </p>
      </Card>
    </div>
  );
}
