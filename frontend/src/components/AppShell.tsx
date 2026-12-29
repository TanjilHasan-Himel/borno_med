'use client';

import {
  Activity,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Stethoscope,
  Tv,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { roleLabel } from '@/lib/format';
import type { UserRole } from '@/lib/types';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/queue', label: 'Live Queue TV', icon: Tv },
  { href: '/patient', label: 'Patient Portal', icon: Activity, roles: ['PATIENT'] },
  {
    href: '/reception',
    label: 'Reception & Ops',
    icon: LayoutDashboard,
    roles: ['RECEPTIONIST', 'ADMIN'],
  },
  { href: '/doctor', label: 'Doctor Console', icon: Stethoscope, roles: ['DOCTOR', 'ADMIN'] },
  {
    href: '/lab',
    label: 'Diagnostic Lab',
    icon: FlaskConical,
    roles: ['LAB_TECH', 'PATHOLOGIST', 'ADMIN'],
  },
  { href: '/api/docs', label: 'API Docs', icon: ClipboardList },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (!item.roles) return true;
    return user ? item.roles.includes(user.role) : false;
  });

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="min-h-screen flex bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-60 lg:flex-col border-r border-line bg-surface">
        <div className="px-5 py-4 border-b border-line flex items-center gap-2.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-md bg-brand text-white flex items-center justify-center font-mono text-sm font-bold">
              CB
            </span>
            <div>
              <p className="text-sm font-semibold leading-none text-ink">CareBridge</p>
              <p className="text-[11px] text-muted mt-0.5">Diagnostics & Care</p>
            </div>
          </Link>
        </div>

        <nav aria-label="Main navigation" className="flex-1 p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            const isExternal = item.href.startsWith('/api/');
            const cls = `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
              active
                ? 'bg-brand-soft text-brand'
                : 'text-muted hover:bg-subtle hover:text-ink'
            }`;
            if (isExternal) {
              return (
                <a key={item.href} href={item.href} target="_blank" rel="noreferrer" className={cls}>
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {item.label}
                </a>
              );
            }
            return (
              <Link key={item.href} href={item.href} className={cls}>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-line">
          {user ? (
            <div className="space-y-2">
              <div className="px-2">
                <p className="text-sm font-medium text-ink truncate">{user.fullName}</p>
                <p className="text-xs text-muted flex items-center gap-1.5">
                  <span>{roleLabel(user.role)}</span>
                  {user.mrn && <span className="font-mono text-[11px]">· {user.mrn}</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-muted hover:bg-subtle hover:text-ink"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="block w-full text-center px-3 py-2 rounded-md bg-brand text-white text-sm font-medium hover:bg-brand-hover"
            >
              Sign in
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-surface border-r border-line flex flex-col">
            <div className="px-4 py-3.5 border-b border-line flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">CareBridge</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMenuOpen(false)}
                className="p-1 rounded-md text-muted hover:bg-subtle"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium ${
                      active ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-subtle hover:text-ink'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            {user && (
              <div className="p-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleLogout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-muted hover:bg-subtle"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="flex-1 bg-black/25"
            onClick={() => setMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-20 border-b border-line bg-surface/95 backdrop-blur-sm px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-line text-muted hover:bg-subtle"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold text-ink truncate">{title}</h1>
              {subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>}
            </div>
          </div>

          {user && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center px-2.5 py-1 rounded border border-line bg-subtle text-xs font-medium text-ink">
                {roleLabel(user.role)}
              </span>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
