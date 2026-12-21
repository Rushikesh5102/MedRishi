import React from 'react';
import { BRANDING } from '@/config/branding';

export type WatermarkVariant = 'default' | 'confidential' | 'draft' | 'pending' | 'test';

export function DocumentWatermark({
  variant = 'default',
  text,
  opacity = 0.06,
}: {
  variant?: WatermarkVariant;
  text?: string;
  opacity?: number;
}) {
  const label = text ?? BRANDING.watermarks[variant];
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 flex items-center justify-center overflow-hidden select-none print:fixed"
      style={{ opacity }}
    >
      <div className="-rotate-30 whitespace-nowrap text-3xl font-bold tracking-widest text-slate-900 dark:text-slate-100 sm:text-5xl">
        {label}
      </div>
    </div>
  );
}
