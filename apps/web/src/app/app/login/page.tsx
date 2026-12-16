'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Building2 } from 'lucide-react';
import type { TenantSessionProfile } from '@medrishi/types';
import { Button, Card, ErrorState, Input } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { useTenantAuth } from '@/components/pharmacy-shell';

export default function PharmacyLoginPage() {
  const router = useRouter();
  const { setSession } = useTenantAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ accessToken: string; profile: TenantSessionProfile }>(
        '/app/auth/login',
        {
          method: 'POST',
          body: {
            email,
            password,
            ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
          },
        },
      );
      setSession(data.accessToken, data.profile);
      router.push('/app/dashboard');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reach MedRishi API');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Portal Selector
        </Link>
        <Card className="p-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-lg bg-teal-50 p-2.5 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Pharmacy Administration</h1>
              <p className="text-xs text-slate-500">Multi-Branch Tenant Portal Sign-In</p>
            </div>
          </div>

          {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium">Work Email</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@pharmacy.in"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">Password</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium">TOTP MFA Code (if enabled)</label>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit code (optional)"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In to Pharmacy Workspace'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
