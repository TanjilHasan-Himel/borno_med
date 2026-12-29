'use client';

import { ArrowRight, Building2, CalendarCheck, FlaskConical, ShieldCheck, Tv } from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleHomePath } from '@/lib/format';
import { useLiveQueue } from '@/lib/use-live-queue';
import type { Branch } from '@/lib/types';

export default function HomePage() {
  const { user } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const { doctors, connected } = useLiveQueue();

  useEffect(() => {
    void apiFetch<{ branches: Branch[] }>('/api/branches')
      .then((res) => setBranches(res.branches))
      .catch(() => setBranches([]));
  }, []);

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="border-b border-line bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-md bg-brand text-white flex items-center justify-center font-mono text-sm font-bold">
              CB
            </span>
            <span className="font-semibold text-ink tracking-tight">CareBridge Diagnostics</span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-4 text-sm">
            <Link href="/queue" className="text-muted hover:text-ink font-medium hidden sm:inline">
              Live Queue
            </Link>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink font-medium hidden sm:inline"
            >
              API Docs
            </a>
            {user ? (
              <Link
                href={roleHomePath(user.role)}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-hover"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-hover"
              >
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-12">
        <section className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-600 animate-live-dot' : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              {connected ? 'Live queue stream connected' : 'Multi-branch Dhaka network'}
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.12]">
              One patient record, live doctor queues, and verified lab reports across every branch.
            </h1>

            <p className="text-base text-muted max-w-2xl leading-relaxed">
              Built for busy diagnostic centers: double-booking-proof appointments, instant serial
              updates without refreshing, emergency schedule alerts, optimistic-locked lab review,
              and an append-only billing ledger.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href={user?.role === 'PATIENT' ? '/patient' : '/login'}
                className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                Book Appointment
              </Link>
              <Link
                href="/queue"
                className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle"
              >
                <Tv className="h-4 w-4 text-brand" aria-hidden="true" />
                Open Live Queue Board
              </Link>
            </div>
          </div>

          {/* Live compact queue snapshot card */}
          <div className="lg:col-span-5 rounded-lg border border-line bg-surface divide-y divide-line">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">Now Serving Snapshot</span>
              <Link href="/queue" className="text-xs font-medium text-brand hover:underline">
                Full TV board
              </Link>
            </div>
            {doctors.length === 0 ? (
              <div className="px-4 py-8 text-sm text-muted text-center">
                Connect the API &amp; database to stream live room serials.
              </div>
            ) : (
              doctors.slice(0, 4).map((doc) => (
                <div key={doc.doctorId} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{doc.doctorName}</p>
                    <p className="text-xs text-muted truncate">
                      {doc.branchName} · {doc.roomNo}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-lg font-bold text-brand tabular leading-none">
                      {doc.nowServingSerial ? `#${String(doc.nowServingSerial).padStart(2, '0')}` : '—'}
                    </p>
                    <p className="text-[11px] text-muted mt-0.5 tabular">
                      {doc.waitingCount + doc.bookedCount} ahead · ~{doc.estimatedWaitMin}m
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Branches */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">Diagnostic Branches</h2>
            <span className="text-xs text-muted">Shared global MRN across all locations</span>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {(branches.length > 0
              ? branches
              : [
                  {
                    id: 'fallback-pan',
                    code: 'PAN',
                    name: 'Panthapath Center',
                    address: '14th Floor, Panthapath Signal, Dhaka 1205',
                    phone: '02-55011220',
                    active_doctors: 2,
                    open_slots_today: 0,
                  },
                  {
                    id: 'fallback-dha',
                    code: 'DHA',
                    name: 'Dhanmondi Clinic',
                    address: 'Road 27, Dhanmondi, Dhaka 1209',
                    phone: '02-55011221',
                    active_doctors: 1,
                    open_slots_today: 0,
                  },
                  {
                    id: 'fallback-utt',
                    code: 'UTT',
                    name: 'Uttara Diagnostics',
                    address: 'Sector 7, Jashimuddin Ave, Uttara, Dhaka 1230',
                    phone: '02-55011222',
                    active_doctors: 1,
                    open_slots_today: 0,
                  },
                ]
            ).map((branch) => (
              <div key={branch.id} className="rounded-lg border border-line bg-surface p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-brand bg-brand-soft px-2 py-0.5 rounded">
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {branch.code}
                  </span>
                  <span className="text-xs text-muted tabular">
                    {branch.active_doctors ?? 0} doctors
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-ink">{branch.name}</h3>
                  <p className="text-xs text-muted mt-1">{branch.address}</p>
                </div>
                <div className="pt-2 border-t border-line flex items-center justify-between text-xs">
                  <span className="font-mono text-muted">{branch.phone}</span>
                  <span className="font-medium text-ink tabular">
                    {branch.open_slots_today ?? 0} open today
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Engineering guarantees strip */}
        <section className="grid sm:grid-cols-3 gap-4 pt-2">
          <div className="rounded-lg border border-line bg-surface p-4 flex gap-3">
            <ShieldCheck className="h-5 w-5 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-ink">Atomic Concurrency Control</h3>
              <p className="text-xs text-muted mt-1">
                Row locks and partial unique indexes guarantee one confirmed booking per slot under
                simultaneous load.
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 flex gap-3">
            <FlaskConical className="h-5 w-5 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-ink">Verified Report Pipeline</h3>
              <p className="text-xs text-muted mt-1">
                Optimistic version locking prevents overwritten edits, and pathologists approve
                separately from lab entry.
              </p>
            </div>
          </div>
          <div className="rounded-lg border border-line bg-surface p-4 flex gap-3">
            <Tv className="h-5 w-5 text-brand shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-ink">Zero-PII Live Queue</h3>
              <p className="text-xs text-muted mt-1">
                Waiting-room screens stream serials and rolling ETAs over SSE without exposing
                patient names or phone numbers.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-5 px-4 sm:px-6 text-center text-xs text-muted">
        CareBridge Diagnostics demo system · All patient records and reports are fictional.
      </footer>
    </div>
  );
}
