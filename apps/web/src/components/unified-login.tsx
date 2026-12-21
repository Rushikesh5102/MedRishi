'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Globe,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { TenantSessionProfile } from '@medrishi/types';
import { Badge, Button, ErrorState, Input } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { BRANDING } from '@/config/branding';
import { WELCOME_FLAG_KEY } from './welcome-overlay';

const PLATFORM_TOKEN_KEY = 'medrishi_platform_access_token';
const TENANT_TOKEN_KEY = 'medrishi_tenant_access_token';
const TENANT_BRANCH_KEY = 'medrishi_tenant_active_branch';

export function UnifiedLogin({
  heading = 'Sign in to MedRishi',
  subheading = 'Access is routed automatically by your verified account role.',
}: {
  heading?: string;
  subheading?: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showMfa, setShowMfa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const payload = {
      email: email.trim().toLowerCase(),
      password,
      ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
    };

    try {
      // 1. Check isolated Developer / Platform Operator domain first
      try {
        const plat = await apiRequest<{ accessToken: string }>('/platform/auth/login', {
          method: 'POST',
          body: payload,
        });
        window.sessionStorage.removeItem(TENANT_TOKEN_KEY);
        window.sessionStorage.removeItem(TENANT_BRANCH_KEY);
        window.sessionStorage.setItem(PLATFORM_TOKEN_KEY, plat.accessToken);
        window.sessionStorage.setItem(WELCOME_FLAG_KEY, '1');
        router.push('/platform/dashboard');
        return;
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.code === 'MFA_REQUIRED') {
            setShowMfa(true);
            setError('Two-factor authentication code required for your operator account.');
            setLoading(false);
            return;
          }
          if (err.code === 'ACCOUNT_SUSPENDED' || err.code === 'ACCOUNT_LOCKED' || err.code === 'INVALID_MFA_CODE') {
            setError(err.message);
            setLoading(false);
            return;
          }
          if (err.status !== 401) {
            throw err;
          }
        } else {
          throw err;
        }
      }

      // 2. Otherwise check isolated Pharmacy / Tenant domain
      try {
        const tenant = await apiRequest<{ accessToken: string; profile: TenantSessionProfile }>(
          '/app/auth/login',
          {
            method: 'POST',
            body: payload,
          },
        );
        window.sessionStorage.removeItem(PLATFORM_TOKEN_KEY);
        window.sessionStorage.setItem(TENANT_TOKEN_KEY, tenant.accessToken);
        const firstBranch = tenant.profile.branches[0]?.id ?? null;
        if (firstBranch) {
          window.sessionStorage.setItem(TENANT_BRANCH_KEY, firstBranch);
        }
        window.sessionStorage.setItem(WELCOME_FLAG_KEY, '1');
        router.push('/app/dashboard');
        return;
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.code === 'MFA_REQUIRED') {
            setShowMfa(true);
            setError('Two-factor authentication code required for your pharmacy account.');
            setLoading(false);
            return;
          }
          if (err.status === 401 && err.code === 'INVALID_CREDENTIALS') {
            setError('Invalid email or password.');
          } else {
            setError(err.message);
          }
          setLoading(false);
          return;
        }
        throw err;
      }
    } catch {
      setError('Unable to reach MedRishi authentication service. Please verify the API is running.');
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-slate-50 dark:bg-slate-950 lg:grid-cols-12">
      {/* Left Brand Showcase Panel */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-slate-950 p-10 text-slate-100 lg:col-span-5 lg:flex xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-teal-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-emerald-600/15 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white shadow-lg shadow-teal-900/40">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">{BRANDING.productName}</div>
            <div className="text-[11px] font-medium text-teal-400">by {BRANDING.parentBrand}</div>
          </div>
        </div>

        <div className="relative z-10 space-y-6">
          <Badge tone="info" className="border-teal-500/30 bg-teal-500/10 text-teal-300">
            Multi-Tenant Pharmacy Operating System
          </Badge>
          <h1 className="text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            Secure, isolated workspace for every pharmacy.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-400">
            One unified sign-in backed by strict JWT domain separation, PostgreSQL Row-Level Security, granular role permissions, and offline-resilient POS operations.
          </p>

          <div className="space-y-3 pt-2 text-xs text-slate-300">
            <div className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
              <div>
                <div className="font-semibold text-white">Zero Cross-Pharmacy Data Leakage</div>
                <div className="text-slate-400">Every pharmacy runs under forced PostgreSQL RLS with independent credentials and roles.</div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
              <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
              <div>
                <div className="font-semibold text-white">Developer Role-Perspective Control</div>
                <div className="text-slate-400">Monitor credentials, customize per-user permissions, and manage every organization separately.</div>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-xl border border-slate-800/80 bg-slate-900/60 p-3.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />
              <div>
                <div className="font-semibold text-white">Built for Indian Pharmacies</div>
                <div className="text-slate-400">FEFO inventory, GST HSN accounting, Schedule H1/X/NDPS registers, and OCR invoice drafts.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-slate-500">
          {BRANDING.copyrightNotice}
        </div>
      </aside>

      {/* Right Authentication Panel */}
      <main className="flex flex-col items-center justify-center px-5 py-10 sm:px-8 lg:col-span-7">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-bold">{BRANDING.productName}</div>
              <div className="text-[11px] text-slate-500">by {BRANDING.parentBrand}</div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
            <div className="mb-6">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {heading}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {subheading}
              </p>
            </div>

            {error ? (
              <div className="mb-4">
                <ErrorState message={error} />
              </div>
            ) : null}

            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {showMfa ? (
                <div>
                  <label htmlFor="login-totp" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    6-Digit Authenticator Code (MFA)
                  </label>
                  <Input
                    id="login-totp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                  />
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowMfa(true)}
                    className="text-xs font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400"
                  >
                    Have a 2FA code?
                  </button>
                </div>
              )}

              <Button type="submit" size="lg" className="w-full" disabled={loading}>
                {loading ? 'Verifying credentials...' : 'Sign In'}
                {!loading ? <ArrowRight className="h-4 w-4" /> : null}
              </Button>
            </form>

            <div className="mt-5 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <Lock className="h-3.5 w-3.5 shrink-0 text-teal-600" />
              <span>
                Developer operators enter the Control Center; pharmacy staff enter their isolated workspace.
              </span>
            </div>
          </div>

          {/* Only public portal is accessible without login */}
          <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 sm:flex-row dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-amber-50 p-2 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Public Medicine Portal
                </div>
                <div className="text-[11px] text-slate-500">
                  No login required · Verified medicine info only
                </div>
              </div>
            </div>
            <Link
              href="/public"
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              Open Public Portal <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-400">
            <Link href="/privacy-policy" className="hover:text-teal-600">Privacy Policy</Link>
            <Link href="/terms-and-conditions" className="hover:text-teal-600">Terms</Link>
            <Link href="/copyright" className="hover:text-teal-600">Copyright</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
