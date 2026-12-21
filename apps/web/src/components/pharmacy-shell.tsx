'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BookOpen,
  Building2,
  ClipboardCheck,
  CreditCard,
  DatabaseBackup,
  FileScan,
  FileText,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Package,
  Pill,
  Search,
  Shield,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Sun,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { PermissionKey, TenantSessionProfile } from '@medrishi/types';
import { Badge, Button, LoadingState, Select } from '@medrishi/ui';
import { apiRequest } from '@/lib/api';
import { useTheme } from './theme-provider';
import { BRANDING } from '@/config/branding';
import { CommandPalette } from './command-palette';
import { WelcomeOverlay } from './welcome-overlay';

const TENANT_TOKEN_KEY = 'medrishi_tenant_access_token';
const TENANT_BRANCH_KEY = 'medrishi_tenant_active_branch';

interface TenantAuthContextValue {
  token: string | null;
  profile: TenantSessionProfile | null;
  activeBranchId: string | null;
  setActiveBranchId: (branchId: string) => void;
  setSession: (token: string, profile?: TenantSessionProfile) => void;
  hasPermission: (perm: PermissionKey) => boolean;
  logout: () => Promise<void>;
}

const TenantAuthContext = createContext<TenantAuthContextValue>({
  token: null,
  profile: null,
  activeBranchId: null,
  setActiveBranchId: () => {},
  setSession: () => {},
  hasPermission: () => false,
  logout: async () => {},
});

export function useTenantAuth() {
  return useContext(TenantAuthContext);
}

export function PharmacyShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<TenantSessionProfile | null>(null);
  const [activeBranchId, setActiveBranchState] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const setActiveBranchId = useCallback((branchId: string) => {
    window.sessionStorage.setItem(TENANT_BRANCH_KEY, branchId);
    setActiveBranchState(branchId);
  }, []);

  const setSession = useCallback((newToken: string, initialProfile?: TenantSessionProfile) => {
    window.sessionStorage.setItem(TENANT_TOKEN_KEY, newToken);
    setToken(newToken);
    if (initialProfile) {
      setProfile(initialProfile);
      const firstBranch = initialProfile.branches[0]?.id ?? null;
      if (firstBranch) {
        window.sessionStorage.setItem(TENANT_BRANCH_KEY, firstBranch);
        setActiveBranchState(firstBranch);
      }
    }
  }, []);

  const hasPermission = useCallback(
    (perm: PermissionKey) => Boolean(profile?.permissions.includes(perm)),
    [profile],
  );

  const logout = useCallback(async () => {
    const activeToken = window.sessionStorage.getItem(TENANT_TOKEN_KEY);
    if (activeToken) {
      try {
        await apiRequest('/app/auth/logout', { method: 'POST', token: activeToken });
      } catch {
        // Proceed with local clear
      }
    }
    window.sessionStorage.removeItem(TENANT_TOKEN_KEY);
    window.sessionStorage.removeItem(TENANT_BRANCH_KEY);
    setToken(null);
    setProfile(null);
    setActiveBranchState(null);
    router.push('/app/login');
  }, [router]);

  useEffect(() => {
    if (pathname === '/app/login') {
      setReady(true);
      return;
    }

    const stored = window.sessionStorage.getItem(TENANT_TOKEN_KEY);
    if (!stored) {
      router.replace('/app/login');
      return;
    }

    setToken(stored);
    apiRequest<TenantSessionProfile>('/app/auth/me', { token: stored })
      .then((me) => {
        setProfile(me);
        const savedBranch = window.sessionStorage.getItem(TENANT_BRANCH_KEY);
        const validSaved = savedBranch && me.allowedBranchIds.includes(savedBranch);
        setActiveBranchState(validSaved ? savedBranch : me.allowedBranchIds[0] ?? null);
        setReady(true);
      })
      .catch(async () => {
        try {
          const refreshed = await apiRequest<{ accessToken: string }>('/app/auth/refresh', {
            method: 'POST',
          });
          window.sessionStorage.setItem(TENANT_TOKEN_KEY, refreshed.accessToken);
          setToken(refreshed.accessToken);
          const me = await apiRequest<TenantSessionProfile>('/app/auth/me', {
            token: refreshed.accessToken,
          });
          setProfile(me);
          setActiveBranchState(me.allowedBranchIds[0] ?? null);
          setReady(true);
        } catch {
          window.sessionStorage.removeItem(TENANT_TOKEN_KEY);
          router.replace('/app/login');
        }
      });
  }, [pathname, router]);

  if (pathname === '/app/login') {
    return (
      <TenantAuthContext.Provider
        value={{ token, profile, activeBranchId, setActiveBranchId, setSession, hasPermission, logout }}
      >
        {children}
      </TenantAuthContext.Provider>
    );
  }

  if (!ready || !profile) {
    return <LoadingState label="Loading pharmacy workspace..." />;
  }

  const navItems: Array<{
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    perm?: PermissionKey;
  }> = [
    { href: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/app/pos', label: 'Billing & POS', icon: CreditCard, perm: 'sales.create' },
    { href: '/app/intelligence', label: 'Medicine Intelligence', icon: Pill, perm: 'medicine.view' },
    { href: '/app/medicines', label: 'Medicine Master', icon: Pill, perm: 'medicine.view' },
    { href: '/app/inventory', label: 'Inventory & Batches', icon: Package, perm: 'inventory.view' },
    { href: '/app/purchases', label: 'Purchases & GRN', icon: ShoppingCart, perm: 'purchase.view' },
    { href: '/app/documents', label: 'Document & Invoice OCR', icon: FileScan, perm: 'purchase.view' },
    { href: '/app/prescriptions', label: 'Prescriptions (Rx)', icon: ClipboardCheck, perm: 'sales.view' },
    { href: '/app/suppliers', label: 'Suppliers', icon: Truck, perm: 'purchase.view' },
    { href: '/app/customers', label: 'Customers', icon: UserCheck, perm: 'sales.view' },
    { href: '/app/accounting', label: 'GST & Registers', icon: BookOpen, perm: 'reports.view' },
    { href: '/app/analytics', label: 'Smart Stock & BI', icon: TrendingUp, perm: 'reports.view' },
    { href: '/app/assistant', label: 'AI Assistant', icon: Sparkles },
    { href: '/app/conditions', label: 'Disease Reference', icon: Stethoscope },
    { href: '/app/integrations', label: 'Gmail & WhatsApp', icon: Mail, perm: 'settings.manage' },
    { href: '/app/migration', label: 'Data Migration Centre', icon: DatabaseBackup, perm: 'settings.manage' },
    { href: '/app/branches', label: 'Branches & Licences', icon: GitBranch },
    { href: '/app/employees', label: 'Employees', icon: Users, perm: 'employees.manage' },
    { href: '/app/roles', label: 'Roles & Permissions', icon: Shield, perm: 'roles.manage' },
    { href: '/app/audit-logs', label: 'Audit Logs', icon: FileText, perm: 'audit.view' },
  ];

  return (
    <TenantAuthContext.Provider
      value={{ token, profile, activeBranchId, setActiveBranchId, setSession, hasPermission, logout }}
    >
      <WelcomeOverlay
        domain="PHARMACY"
        displayName={profile.fullName}
        roleLabel={
          profile.roles[0]?.roleCode === 'OWNER'
            ? 'Admin'
            : profile.roles[0]?.roleName ?? 'Team Member'
        }
        orgName={profile.organizationName}
      />
      <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
        <aside className="hidden w-64 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:flex print:hidden">
          <div className="flex items-center gap-2.5 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <Building2 className="h-5 w-5 text-teal-600" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{profile.organizationName}</div>
              <div className="text-[11px] text-slate-500">MedRishi Pharmacy OS</div>
            </div>
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
            {navItems
              .filter((item) => !item.perm || hasPermission(item.perm))
              .map((item) => {
                const Icon = item.icon;
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      active
                        ? 'bg-gradient-to-r from-teal-50 to-cyan-50 text-teal-800 shadow-xs ring-1 ring-teal-200/70 dark:from-teal-950/70 dark:to-cyan-950/50 dark:text-teal-300 dark:ring-teal-800/60'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}

            <div className="pt-5">
              <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                External
              </div>
              <div className="mt-1 space-y-0.5 px-1 text-xs">
                <Link
                  href="/public"
                  className="block rounded-lg px-2 py-1.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800"
                >
                  Open Public Medicine Portal ↗
                </Link>
              </div>
            </div>
          </nav>

          <div className="border-t border-slate-200 p-4 text-xs dark:border-slate-800">
            <div className="truncate font-semibold">{profile.fullName}</div>
            <div className="truncate text-slate-500">{profile.email}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {profile.roles.slice(0, 2).map((r, idx) => (
                <Badge key={`${r.roleId}-${idx}`} tone="info">
                  {r.roleName}
                </Badge>
              ))}
            </div>
          </div>
        </aside>

        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          items={navItems
            .filter((item) => !item.perm || hasPermission(item.perm))
            .map((item) => ({ href: item.href, label: item.label, perm: item.perm }))}
        />

        {mobileMenuOpen ? (
          <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true" aria-label="Mobile navigation">
            <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative z-10 flex w-64 flex-col bg-white p-3 shadow-xl dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                <span className="truncate text-sm font-semibold">{profile.organizationName}</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close menu" className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-0.5 overflow-y-auto">
                {navItems
                  .filter((item) => !item.perm || hasPermission(item.perm))
                  .map((item) => {
                    const Icon = item.icon;
                    const active = pathname.startsWith(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                          active
                            ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    );
                  })}
              </nav>
            </div>
          </div>
        ) : null}

        <div className="flex flex-1 flex-col min-w-0 bg-medrishi-mesh">
          <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 py-3 surface-glass sm:px-6 dark:border-slate-800/80 dark:bg-slate-900/85 print:hidden">
            <div className="flex items-center gap-2 sm:gap-3">
              <Button
                variant="ghost"
                size="sm"
                className="md:hidden"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
              >
                <Menu className="h-4 w-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open command palette"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Jump...</span>
                <kbd className="hidden rounded bg-slate-100 px-1 text-[10px] font-mono text-slate-500 sm:inline dark:bg-slate-800">
                  Ctrl+K
                </kbd>
              </Button>
              <span className="hidden text-xs font-medium text-slate-500 sm:inline">Active Branch:</span>
              <Select
                aria-label="Branch selector"
                className="h-9 w-64 text-xs"
                value={activeBranchId ?? ''}
                onChange={(e) => setActiveBranchId(e.target.value)}
              >
                {profile.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name} ({b.city})
                  </option>
                ))}
              </Select>
              <Badge tone="neutral">{profile.branchAccessScope}</Badge>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={toggleTheme} aria-label="Toggle theme">
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </Button>
              <Button variant="outline" size="sm" onClick={logout}>
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </Button>
            </div>
          </header>

          <main className="flex-1 p-6">{children}</main>
          <footer className="border-t border-slate-200 px-6 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{BRANDING.fullAttribution}</span>
              <span>{BRANDING.copyrightNotice}</span>
            </div>
          </footer>
        </div>
      </div>
    </TenantAuthContext.Provider>
  );
}
