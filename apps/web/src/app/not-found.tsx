'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Compass, Home, Pill, RefreshCw, Search, Sparkles, Stethoscope } from 'lucide-react';
import { BRANDING } from '@/config/branding';

const DIAGNOSES = [
  {
    code: 'RX-404-OCR',
    line: "The doctor's handwriting was so cursive that even our OCR gave up and went for chai.",
    rx: '1 tablet of Double-Check The URL, twice daily.',
  },
  {
    code: 'RX-404-EXP',
    line: 'We checked behind the Dolo 650, under the counter, and in the cold fridge — this page is officially out of stock.',
    rx: 'Stat dose of Home Page with plenty of water.',
  },
  {
    code: 'RX-404-FEFO',
    line: 'First Expiry, First Out: this link expired before you even clicked it.',
    rx: 'Apply one fresh click to a working route.',
  },
  {
    code: 'RX-404-SCH',
    line: 'Schedule H-Oops! Dispensing this page requires a URL that actually exists in our universe.',
    rx: 'Consult your browser address bar immediately.',
  },
  {
    code: 'RX-404-GST',
    line: 'Even our accountant reconciled the Trial Balance twice and still couldn’t find this page.',
    rx: '0% GST, 100% lost. Head back before audit season.',
  },
  {
    code: 'RX-404-MIG',
    line: 'Our legacy migration agent tried looking for this page in 1998 DBF files. Still nothing.',
    rx: 'Switch to the Public Portal for instant relief.',
  },
];

const POP_ITEMS = [
  { id: 1, x: '12%', y: '18%', rotate: '-18deg', text: '💊' },
  { id: 2, x: '84%', y: '22%', rotate: '14deg', text: '🧪' },
  { id: 3, x: '18%', y: '76%', rotate: '22deg', text: '🩹' },
  { id: 4, x: '82%', y: '74%', rotate: '-14deg', text: '🩺' },
  { id: 5, x: '50%', y: '10%', rotate: '8deg', text: '✨' },
];

export default function NotFoundPage() {
  const [diagIndex, setDiagIndex] = useState(0);
  const [shakeCount, setShakeCount] = useState(0);
  const [wobble, setWobble] = useState(false);

  const diagnosis = DIAGNOSES[diagIndex] ?? DIAGNOSES[0]!;

  const rxNumber = useMemo(
    () => `MR-404-${String((diagIndex + 1) * 108 + shakeCount * 7).padStart(4, '0')}`,
    [diagIndex, shakeCount],
  );

  const cycleDiagnosis = () => {
    setDiagIndex((prev) => (prev + 1) % DIAGNOSES.length);
    setWobble(true);
    setTimeout(() => setWobble(false), 380);
  };

  const popPill = () => {
    setShakeCount((c) => c + 1);
    setWobble(true);
    setTimeout(() => setWobble(false), 380);
  };

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-amber-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Funky subtle polka-grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.22] dark:opacity-[0.14]"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1.25px, transparent 0)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Glowing funky color blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-teal-300/40 blur-3xl dark:bg-teal-600/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-fuchsia-300/40 blur-3xl dark:bg-fuchsia-600/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300/35 blur-3xl dark:bg-amber-500/15"
      />

      {/* Floating pharmacy doodles */}
      {POP_ITEMS.map((item) => (
        <span
          key={item.id}
          aria-hidden="true"
          className="pointer-events-none absolute hidden select-none text-3xl opacity-70 transition-transform duration-500 motion-reduce:transition-none sm:inline-block"
          style={{
            left: item.x,
            top: item.y,
            transform: `rotate(${item.rotate}) scale(${wobble ? 1.2 : 1})`,
          }}
        >
          {item.text}
        </span>
      ))}

      <div className="relative z-10 flex w-full max-w-2xl flex-col items-center text-center">
        {/* Funky sticker pills */}
        <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
          <span className="-rotate-3 rounded-full border-2 border-slate-900 bg-lime-300 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-900 shadow-[3px_3px_0px_#0f172a] dark:border-slate-100 dark:shadow-[3px_3px_0px_#f1f5f9]">
            Batch: Lost-in-Space
          </span>
          <span className="rotate-2 rounded-full border-2 border-slate-900 bg-rose-300 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-900 shadow-[3px_3px_0px_#0f172a] dark:border-slate-100 dark:shadow-[3px_3px_0px_#f1f5f9]">
            Side Effect: Mild Confusion
          </span>
        </div>

        {/* Giant funky 4 [Capsule] 4 */}
        <div className="flex items-center justify-center gap-2 sm:gap-5 select-none">
          <span className="-rotate-6 text-8xl font-black tracking-tighter text-slate-900 drop-shadow-[6px_6px_0px_#2dd4bf] sm:text-[9.5rem] dark:text-white dark:drop-shadow-[6px_6px_0px_#14b8a6]">
            4
          </span>

          <button
            type="button"
            onClick={popPill}
            title="Click the giant capsule for a vibe check"
            className={`group relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-slate-900 bg-gradient-to-br from-teal-400 via-cyan-300 to-amber-300 shadow-[8px_8px_0px_#0f172a] transition-all duration-200 hover:-translate-y-1 hover:rotate-12 active:translate-y-0.5 motion-reduce:transition-none sm:h-36 sm:w-36 dark:border-slate-100 dark:shadow-[8px_8px_0px_#f1f5f9] ${
              wobble ? 'rotate-[22deg] scale-110' : '-rotate-12'
            }`}
            aria-label="Interactive capsule button"
          >
            <Pill className="h-12 w-12 text-slate-900 transition-transform duration-200 group-hover:scale-110 sm:h-16 sm:w-16" strokeWidth={2.5} />
            {shakeCount > 0 ? (
              <span className="absolute -top-3 -right-3 rounded-full border-2 border-slate-900 bg-fuchsia-400 px-2 py-0.5 text-[11px] font-black text-slate-900 shadow-[2px_2px_0px_#0f172a]">
                +{shakeCount}
              </span>
            ) : null}
          </button>

          <span className="rotate-6 text-8xl font-black tracking-tighter text-slate-900 drop-shadow-[6px_6px_0px_#e879f9] sm:text-[9.5rem] dark:text-white dark:drop-shadow-[6px_6px_0px_#d946ef]">
            4
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl">
          Oops! Looks like someone misplaced this aisle.
        </h1>
        <p className="mt-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
          {shakeCount === 0
            ? 'Psst… tap the giant capsule above or get a second opinion below.'
            : `Nice! You shook the capsule ${shakeCount} time${shakeCount === 1 ? '' : 's'}. Zero calories, 100% drama.`}
        </p>

        {/* Funky Rx Prescription Slip */}
        <section
          aria-live="polite"
          className="relative mt-6 w-full max-w-lg rounded-2xl border-2 border-dashed border-slate-900 bg-white p-5 text-left shadow-[8px_8px_0px_#0f172a] dark:border-slate-200 dark:bg-slate-900 dark:shadow-[8px_8px_0px_#334155]"
        >
          {/* Red rubber stamp */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-3 right-4 rotate-12 rounded-md border-2 border-rose-600 bg-rose-50/90 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-rose-600 dark:bg-rose-950/80 dark:text-rose-300"
          >
            OUT OF STOCK
          </div>

          <div className="flex items-center justify-between border-b-2 border-dashed border-slate-200 pb-2.5 dark:border-slate-700">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-slate-900 bg-teal-300 text-slate-900 dark:border-slate-100">
                <Stethoscope className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-black uppercase tracking-wider">Official 404 Prescription</div>
                <div className="font-mono text-[10px] text-slate-500">Rx No: {rxNumber} · Refills: ∞</div>
              </div>
            </div>
            <span className="font-mono text-[10px] font-bold text-slate-500">{diagnosis.code}</span>
          </div>

          <div className="mt-3 space-y-2 text-sm">
            <p className="font-semibold text-slate-900 dark:text-white">
              <span className="mr-1.5 font-mono text-lg font-black text-teal-600 dark:text-teal-400">℞</span>
              {diagnosis.line}
            </p>
            <p className="rounded-lg border border-amber-300 bg-amber-100/70 px-3 py-2 text-xs font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <Sparkles className="mr-1 inline h-3.5 w-3.5" />
              <strong>Suggested Dose:</strong> {diagnosis.rx}
            </p>
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-500">
            <span>Signed: Dr. Browser NotFound, MD (URL)</span>
            <button
              type="button"
              onClick={cycleDiagnosis}
              className="inline-flex items-center gap-1 rounded-full border-2 border-slate-900 bg-amber-200 px-2.5 py-1 text-[11px] font-bold text-slate-900 transition hover:-translate-y-0.5 hover:bg-amber-300 motion-reduce:transition-none dark:border-slate-100"
            >
              <RefreshCw className="h-3 w-3" /> Second Opinion
            </button>
          </div>
        </section>

        {/* Action buttons */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-900 bg-teal-400 px-5 py-2.5 text-sm font-black text-slate-900 shadow-[4px_4px_0px_#0f172a] transition hover:-translate-y-0.5 hover:bg-teal-300 motion-reduce:transition-none dark:border-slate-100 dark:shadow-[4px_4px_0px_#f1f5f9]"
          >
            <Home className="h-4 w-4" /> Take Me Home
          </Link>
          <Link
            href="/public"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-900 bg-white px-5 py-2.5 text-sm font-bold text-slate-900 shadow-[4px_4px_0px_#0f172a] transition hover:-translate-y-0.5 hover:bg-slate-50 motion-reduce:transition-none dark:border-slate-100 dark:bg-slate-900 dark:text-white dark:shadow-[4px_4px_0px_#f1f5f9] dark:hover:bg-slate-800"
          >
            <Search className="h-4 w-4" /> Public Medicine Portal
          </Link>
          <Link
            href="/public/pricing"
            className="inline-flex items-center gap-2 rounded-xl border-2 border-slate-900 bg-fuchsia-300 px-4 py-2.5 text-sm font-bold text-slate-900 shadow-[4px_4px_0px_#0f172a] transition hover:-translate-y-0.5 hover:bg-fuchsia-200 motion-reduce:transition-none dark:border-slate-100 dark:shadow-[4px_4px_0px_#f1f5f9]"
          >
            <Compass className="h-4 w-4" /> See Pricing
          </Link>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-900/40 bg-transparent px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-slate-900 hover:bg-white/60 dark:border-slate-600 dark:text-slate-300 dark:hover:border-slate-300 dark:hover:bg-slate-900/60"
          >
            <ArrowLeft className="h-4 w-4" /> Go Back
          </button>
        </div>

        <footer className="mt-8 text-[11px] font-medium text-slate-500">
          {BRANDING.fullAttribution} · {BRANDING.copyrightNotice}
        </footer>
      </div>
    </main>
  );
}
