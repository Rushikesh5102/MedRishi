'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Building2,
  FileText,
  LogOut,
  Moon,
  Pill,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import type { PlatformJwtPayload } from '@medrishi/types';
import { Badge, Button, LoadingState } from '@medrishi/ui';
import { apiRequest } from '@/lib/api';
import { useTheme } from './theme-provider';
import { BRANDING } from '@/config/branding';
import { WelcomeOverlay } from './welcome-overlay';

const PLATFORM_TOKEN_KEY = 'medrishi_platform_access_token';

interface PlatformAuthContextValue {
  token: string | null;
  user: PlatformJwtPayload | null;
  setSession: (token: string) => void;
  logout: () => Promise<void>;
}

const PlatformAuthContext = createContext<PlatformAuthContextValue>({
  token: null,
  user: null,
  setSession: () => {},
  logout: async () => {},
});

export function usePlatformAuth() {
  return useContext(PlatformAuthContext);
}

export function PlatformShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PlatformJwtPayload | null>(null);
  const [ready, setReady] = useState(false);

  const setSession = useCallback((newToken: string) => {
    window.sessionStorage.setItem(PLATFORM_TOKEN_KEY, newToken);
    setToken(newToken);
  }, []);

  const logout = useCallback(async () => {
    const activeToken = window.sessionStorage.getItem(PLATFORM_TOKEN_KEY);
    if (activeToken) {
      try {
        await apiRequest('/platform/auth/logout', { method: 'POST', token: activeToken });
      } catch {
        // Proceed with local clear
      }
    }
    window.sessionStorage.removeItem(PLATFORM_TOKEN_KEY);
    setToken(null);
    setUser(null);
    router.push('/platform/login');
  }, [router]);

  useEffect(() => {
    if (pathname === '/platform/login') {
      setReady(true);
      return;
    }

    const stored = window.sessionStorage.getItem(PLATFORM_TOKEN_KEY);
    if (!stored) {
      router.replace('/platform/login');
      return;
    }

    setToken(stored);
    apiRequest<PlatformJwtPayload>('/platform/auth/me', { token: stored })
      .then((me) => {
        setUser(me);
        setReady(true);
      })
      .catch(async () => {
        try {
          const refreshed = await apiRequest<{ accessToken: string }>('/platform/auth/refresh', {
            method: 'POST',
          });
          window.sessionStorage.setItem(PLATFORM_TOKEN_KEY, refreshed.accessToken);
          setToken(refreshed.accessToken);
          const me = await apiRequest<PlatformJwtPayload>('/platform/auth/me', {
            token: refreshed.accessToken,
          });
          setUser(me);
          setReady(true);
        } catch {
          window.sessionStorage.removeItem(PLATFORM_TOKEN_KEY);
          router.replace('/platform/login');
        }
      });
  }, [pathname, router]);

  if (pathname === '/platform/login') {
    return (
      <PlatformAuthContext.Provider value={{ token, user, setSession, logout }}>
        {children}
      </PlatformAuthContext.Provider>
    );
  }

  if (!ready || !user) {
    return <LoadingState label="Verifying platform operator session..." />;
  }

  const navItems = [
    { href: '/platform/dashboard', label: 'Overview & Health', icon: Activity },
    { href: '/platform/organizations', label: 'Organizations', icon: Building2 },
    { href: '/platform/catalog', label: 'Global Medicine Catalog', icon: Pill },
    { href: '/platform/users', label: 'Platform Operators', icon: Users },
    { href: '/platform/audit-logs', label: 'Platform Audit Logs', icon: FileText },
  ];

  return (
    <PlatformAuthContext.Provider value={{ token, user, setSession, logout }}>
      <WelcomeOverlay
        domain="DEVELOPER"
        displayName={user.email}
        roleLabel={user.role}
      />
      <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
        <aside className="hidden w-64 flex-col border-r border-slate-800/80 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-slate-100 shadow-lg md:flex">
          <div className="flex items-center gap-2.5 border-b border-slate-800/80 px-5 py-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-sm shadow-teal-500/30">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-bold tracking-tight">MedRishi Control</div>
              <div className="text-[11px] text-teal-400">Developer Control Center</div>
            </div>
          </div>
          <nav className="flex-1 space-y-1 px-3 py-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    active
                      ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-sm shadow-teal-600/30'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}

            <div className="pt-6">
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Security Boundary
              </div>
              <div className="mt-2 space-y-1 px-3 text-xs text-slate-400">
                <div className="flex items-center justify-between py-1">
                  <span>Separate JWT Domain</span>
                  <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-[10px] text-emerald-400">Active</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span>RLS Tenant Isolation</span>
                  <span className="rounded bg-emerald-950 px-1.5 py-0.5 text-[10px] text-emerald-400">Forced</span>
                </div>
              </div>
            </div>
          </nav>
          <div className="border-t border-slate-800 p-4 text-xs text-slate-400">
            <div className="truncate font-medium text-slate-200">{user.email}</div>
            <div className="mt-1 flex items-center justify-between">
              <Badge tone="info">{user.role}</Badge>
            </div>
          </div>
        </aside>

        <div className="flex flex-1 flex-col bg-medrishi-mesh">
          <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200/80 bg-white/85 px-6 surface-glass dark:border-slate-800/80 dark:bg-slate-900/85">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-900 dark:text-white md:hidden">
                MedRishi Control
              </span>
              <Badge tone="warning">Isolated Platform Boundary — Zero Tenant PII Access</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              <Button variant="outline" size="sm" onClick={logout}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </div>
          </header>
          <main className="flex-1 p-6">{children}</main>
          <footer className="border-t border-slate-200 px-6 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{BRANDING.fullAttribution} — Developer Control Center</span>
              <span>{BRANDING.copyrightNotice}</span>
            </div>
          </footer>
        </div>
      </div>
    </PlatformAuthContext.Provider>
  );
}
