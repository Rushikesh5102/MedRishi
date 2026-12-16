'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, ArrowLeft } from 'lucide-react';
import { Button, Card, ErrorState, Input } from '@medrishi/ui';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePlatformAuth } from '@/components/platform-shell';

export default function PlatformLoginPage() {
  const router = useRouter();
  const { setSession } = usePlatformAuth();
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
      const data = await apiRequest<{ accessToken: string }>('/platform/auth/login', {
        method: 'POST',
        body: {
          email,
          password,
          ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
        },
      });
      setSession(data.accessToken);
      router.push('/platform/dashboard');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reach MedRishi API');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 px-4 text-slate-100">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Portal Selector
        </Link>
        <Card className="border-slate-800 bg-slate-900 p-7 text-slate-100">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-lg bg-teal-950 p-2.5 text-teal-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Developer Control Center</h1>
              <p className="text-xs text-slate-400">Platform Operator Authentication Only</p>
            </div>
          </div>

          {error ? <div className="mb-4"><ErrorState message={error} /></div> : null}

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Operator Email</label>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@medrishi.local"
                className="border-slate-700 bg-slate-950 text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">Password</label>
              <Input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="border-slate-700 bg-slate-950 text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                TOTP MFA Code (if enabled)
              </label>
              <Input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="6-digit code (optional)"
                className="border-slate-700 bg-slate-950 text-white"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Authenticating...' : 'Sign In to Control Center'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
