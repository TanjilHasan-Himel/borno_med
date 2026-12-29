'use client';

import { ArrowLeft, Shield } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleHomePath } from '@/lib/format';
import type { User } from '@/lib/types';

const DEMO_ACCOUNTS = [
  { label: 'Patient', email: 'patient@carebridge.demo', hint: 'Book, live serial, reports' },
  { label: 'Reception', email: 'reception@carebridge.demo', hint: 'Lookup, billing, audit' },
  { label: 'Doctor', email: 'doctor@carebridge.demo', hint: 'Queue & emergency delay' },
  { label: 'Lab Tech', email: 'lab@carebridge.demo', hint: 'Sample & results entry' },
  { label: 'Pathologist', email: 'pathologist@carebridge.demo', hint: 'Approve & notify' },
  { label: 'Admin', email: 'admin@carebridge.demo', hint: 'All branches & KPIs' },
];

export default function LoginPage() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { fullName, phone, email, password };
      const res = await apiFetch<{ user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setUser(res.user);
      router.push(roleHomePath(res.user.role));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-center px-4 py-10">
      <div className="max-w-4xl w-full mx-auto space-y-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to CareBridge
        </Link>

        <div className="grid md:grid-cols-12 rounded-lg border border-line bg-surface overflow-hidden">
          {/* Form Column */}
          <div className="md:col-span-7 p-6 sm:p-8 space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="h-7 w-7 rounded bg-brand text-white flex items-center justify-center font-mono text-xs font-bold">
                  CB
                </span>
                <span className="text-sm font-semibold text-ink">CareBridge Diagnostics</span>
              </div>
              <h1 className="text-2xl font-bold text-ink pt-2">
                {mode === 'login' ? 'Sign in to your workspace' : 'Create patient account'}
              </h1>
              <p className="text-sm text-muted">
                {mode === 'login'
                  ? 'Role-scoped access verified on the server via HttpOnly JWT.'
                  : 'Get a single global MRN usable across all Dhaka branches.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-900"
              >
                {error}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label htmlFor="fullName" className="block text-sm font-medium text-ink mb-1">
                      Full name
                    </label>
                    <input
                      id="fullName"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
                      placeholder="e.g. Anika Rahman"
                    />
                  </div>
                  <div>
                    <label htmlFor="phone" className="block text-sm font-medium text-ink mb-1">
                      Mobile number
                    </label>
                    <input
                      id="phone"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm font-mono text-ink"
                      placeholder="017XXXXXXXX"
                    />
                  </div>
                </>
              )}

              <div>
                <label htmlFor="email" className="block text-sm font-medium text-ink mb-1">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
                  placeholder="you@carebridge.demo"
                />
              </div>

              <div>
                <label htmlFor="password" className="block text-sm font-medium text-ink mb-1">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink"
                  placeholder="••••••••"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign in'
                    : 'Register & open portal'}
              </button>
            </form>

            <p className="text-sm text-muted">
              {mode === 'login' ? (
                <>
                  New patient?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className="font-medium text-brand hover:underline"
                  >
                    Register here
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className="font-medium text-brand hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </p>
          </div>

          {/* Demo Role Fill Panel */}
          <aside className="md:col-span-5 bg-subtle border-t md:border-t-0 md:border-l border-line p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Shield className="h-4 w-4 text-brand" aria-hidden="true" />
              Reviewer Demo Accounts
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Click any role to populate the login form (password:{' '}
              <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-line text-ink">
                Demo@1234
              </code>
              ). Still authenticates through the real backend endpoint.
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setEmail(acct.email);
                    setPassword('Demo@1234');
                    setError(null);
                  }}
                  className="w-full text-left rounded-md border border-line bg-surface px-3 py-2 hover:border-brand transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-ink">{acct.label}</span>
                    <span className="text-[11px] font-mono text-muted truncate">{acct.email}</span>
                  </div>
                  <p className="text-xs text-muted mt-0.5">{acct.hint}</p>
                </button>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
