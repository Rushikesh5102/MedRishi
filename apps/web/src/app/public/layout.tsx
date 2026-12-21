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
    <div className="min-h-screen bg-slate-50 bg-medrishi-mesh text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 surface-glass dark:border-slate-800/80 dark:bg-slate-900/85">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <Link href="/public" className="group flex items-center gap-2.5 font-bold tracking-tight text-slate-900 dark:text-white">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-sm shadow-teal-500/30 transition group-hover:scale-105">
              <Globe className="h-4 w-4" />
            </span>
            <span className="flex flex-col leading-none">
              <span className="text-sm font-bold text-slate-900 dark:text-white">MedRishi</span>
              <span className="text-[10px] font-medium text-teal-600 dark:text-teal-400">Public Medicine Portal</span>
            </span>
          </Link>
          <nav className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-slate-600 sm:text-sm dark:text-slate-300">
            <Link href="/public" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300">
              Medicine Search
            </Link>
            <Link href="/public/about" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300">
              About Software
            </Link>
            <Link href="/public/conditions" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300">
              Diseases
            </Link>
            <Link href="/public/safety-notices" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300">
              Safety Notices
            </Link>
            <Link href="/public/pricing" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300">
              Pricing
            </Link>
            <Link href="/public/legal" className="rounded-lg px-2.5 py-1.5 transition hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300">
              Legal
            </Link>
            <Link
              href="/"
              className="ml-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      <div className="border-b border-amber-200/80 bg-amber-50/90 px-6 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <div className="mx-auto flex max-w-6xl items-center gap-2">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          <span>
            <strong>Public Educational Reference Only:</strong> Does not prescribe medicines, recommend self-medication, or expose private pharmacy inventory. Consult a registered medical practitioner.
          </span>
        </div>
      </div>

      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>

      <footer className="mt-10 border-t border-slate-200/80 bg-white/80 px-6 py-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <span>
            <strong className="text-slate-800 dark:text-slate-200">{BRANDING.fullAttribution}</strong> · {BRANDING.copyrightNotice}
          </span>
          <div className="flex flex-wrap gap-4">
            <Link href="/privacy-policy" className="transition hover:text-teal-700 dark:hover:text-teal-300">Privacy Policy</Link>
            <Link href="/terms-and-conditions" className="transition hover:text-teal-700 dark:hover:text-teal-300">Terms &amp; Conditions</Link>
            <Link href="/copyright" className="transition hover:text-teal-700 dark:hover:text-teal-300">Copyright &amp; IP</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
