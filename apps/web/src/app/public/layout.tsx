import type { Metadata } from 'next';
import Link from 'next/link';
import { Globe, ShieldAlert } from 'lucide-react';
import { BRANDING } from '@/config/branding';

export const metadata: Metadata = {
  title: 'MedRishi Public Medicine Intelligence & Safety Portal',
  description:
    'Search Indian medicines by brand, generic composition, manufacturer, or barcode. View NPPA ceiling prices, CDSCO safety notices, and educational disease references.',
};

export default function PublicPortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link href="/public" className="flex items-center gap-2 font-bold text-teal-700 dark:text-teal-400">
            <Globe className="h-5 w-5" />
            <span>MedRishi Public Portal</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Link href="/public" className="hover:text-teal-700">
              Medicine Search
            </Link>
            <Link href="/public/conditions" className="hover:text-teal-700">
              Disease Reference
            </Link>
            <Link href="/public/safety-notices" className="hover:text-teal-700">
              Safety Notices &amp; FAQs
            </Link>
            <Link href="/public/pricing" className="hover:text-teal-700">
              Plans &amp; Pricing
            </Link>
            <Link href="/public/legal" className="hover:text-teal-700">
              Legal &amp; Disclaimer
            </Link>
            <Link href="/" className="text-xs text-slate-400 hover:text-slate-600">
              All Portals
            </Link>
          </nav>
        </div>
      </header>

      <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-xs text-amber-900">
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            <strong>Public Educational Reference Only:</strong> Does not prescribe medicines, recommend self-medication, or expose private pharmacy inventory. Consult a registered medical practitioner.
          </span>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>

      <footer className="border-t border-slate-200 bg-white px-6 py-5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>
            <strong>{BRANDING.fullAttribution}</strong> · {BRANDING.copyrightNotice}
          </span>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy-policy" className="hover:text-teal-700">Privacy Policy</Link>
            <Link href="/terms-and-conditions" className="hover:text-teal-700">Terms &amp; Conditions</Link>
            <Link href="/copyright" className="hover:text-teal-700">Copyright &amp; IP</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
