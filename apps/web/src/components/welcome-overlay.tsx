'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, Building2, Sparkles } from 'lucide-react';
import { BRANDING } from '@/config/branding';

export const WELCOME_FLAG_KEY = 'medrishi_show_welcome';

export function WelcomeOverlay({
  domain,
  displayName,
  roleLabel,
  orgName,
}: {
  domain: 'DEVELOPER' | 'PHARMACY';
  displayName?: string | null;
  roleLabel?: string | null;
  orgName?: string | null;
}) {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(WELCOME_FLAG_KEY) === '1') {
        window.sessionStorage.removeItem(WELCOME_FLAG_KEY);
        setVisible(true);
        const t1 = window.setTimeout(() => setFading(true), 1500);
        const t2 = window.setTimeout(() => setVisible(false), 1950);
        return () => {
          window.clearTimeout(t1);
          window.clearTimeout(t2);
        };
      }
    } catch {
      // Ignore storage errors
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        setFading(true);
        window.setTimeout(() => setVisible(false), 200);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);

  if (!visible) return null;

  const isDev = domain === 'DEVELOPER';
  const headline = isDev
    ? 'Welcome, Developer'
    : roleLabel
      ? `Welcome, ${roleLabel}`
      : displayName
        ? `Welcome, ${displayName}`
        : 'Welcome back';

  const subtitle = isDev
    ? [displayName, 'Developer Control Center'].filter(Boolean).join(' · ')
    : [displayName, orgName].filter(Boolean).join(' · ');

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={() => {
        setFading(true);
        window.setTimeout(() => setVisible(false), 200);
      }}
      className={`fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-slate-950/80 px-6 backdrop-blur-md transition-opacity duration-400 motion-reduce:transition-none ${
        fading ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div
        className={`w-full max-w-md rounded-2xl border p-8 text-center shadow-2xl transition-all duration-400 motion-reduce:transition-none ${
          isDev
            ? 'border-teal-500/40 bg-slate-900 text-white'
            : 'border-slate-200 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
        } ${fading ? 'scale-95 opacity-0' : 'scale-100 opacity-100'}`}
      >
        <div
          className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl shadow-lg ${
            isDev ? 'bg-teal-600 text-white shadow-teal-900/50' : 'bg-teal-50 text-teal-700 dark:bg-teal-950 dark:text-teal-300'
          }`}
        >
          {isDev ? <ShieldCheck className="h-8 w-8" /> : <Building2 className="h-8 w-8" />}
        </div>

        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-teal-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
          <Sparkles className="h-3 w-3" />
          {isDev ? 'Platform Access Verified' : 'Workspace Unlocked'}
        </div>

        <h2 className="text-3xl font-bold tracking-tight">{headline}</h2>
        {subtitle ? (
          <p className={`mt-2 text-sm ${isDev ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
            {subtitle}
          </p>
        ) : null}

        <p className={`mt-6 text-[11px] ${isDev ? 'text-slate-500' : 'text-slate-400'}`}>
          {BRANDING.fullAttribution} · Click anywhere to continue
        </p>
      </div>
    </div>
  );
}
