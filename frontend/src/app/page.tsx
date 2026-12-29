'use client';

import {
  ArrowRight,
  Building2,
  CalendarCheck,
  Clock,
  FlaskConical,
  Languages,
  ShieldCheck,
  Tv,
} from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleHomePath } from '@/lib/format';
import { useLiveQueue } from '@/lib/use-live-queue';
import type { Branch } from '@/lib/types';

const COPY = {
  en: {
    liveQueue: 'Live Queue',
    apiDocs: 'API Docs',
    openWorkspace: 'Open Workspace',
    signIn: 'Sign in',
    streamOn: 'Live queue stream connected',
    streamOff: 'Multi-branch Dhaka network',
    headline: 'One patient record, live doctor queues, and verified lab reports across every branch.',
    sub: 'Built for busy diagnostic centers: double-booking-proof appointments, instant serial updates without refreshing, emergency schedule alerts, optimistic-locked lab review, and an append-only billing ledger.',
    bookBtn: 'Book Appointment',
    tvBtn: 'Open Live Queue Board',
    fastestLabel: 'Fastest available right now',
    snapshot: 'Now Serving Snapshot',
    fullTv: 'Full TV board',
    offlineMsg: 'Connect the database password in backend/.env to stream live room serials.',
    branchesTitle: 'Diagnostic Branches',
    branchesSub: 'Shared global MRN across all locations',
    footer: 'হাসপাতাল টেক · All patient records and reports in this demo are fictional.',
  },
  bn: {
    liveQueue: 'লাইভ সিরিয়াল',
    apiDocs: 'এপিআই ডক্স',
    openWorkspace: 'ওয়ার্কস্পেস খুলুন',
    signIn: 'লগইন করুন',
    streamOn: 'লাইভ সিরিয়াল স্ট্রিম চালু আছে',
    streamOff: 'মাল্টি-ব্রাঞ্চ ঢাকা নেটওয়ার্ক',
    headline: 'একই রোগীর রেকর্ড, লাইভ ডাক্তার সিরিয়াল এবং যাচাইকৃত ল্যাব রিপোর্ট সব শাখায়।',
    sub: 'ব্যস্ত ডায়াগনস্টিক সেন্টারের জন্য তৈরি: ডাবল-বুকিং প্রতিরোধ, রিফ্রেশ ছাড়াই লাইভ সিরিয়াল আপডেট, জরুরি সময়সূচি অ্যালার্ট, অপ্টিমিস্টিক লক ল্যাব রিভিউ এবং নিরাপদ বিলিং লেজার।',
    bookBtn: 'অ্যাপয়েন্টমেন্ট নিন',
    tvBtn: 'লাইভ টিভি বোর্ড দেখুন',
    fastestLabel: 'এখন সবচেয়ে কম অপেক্ষার ডাক্তার',
    snapshot: 'এখন চলছে (লাইভ)',
    fullTv: 'পূর্ণ বোর্ড',
    offlineMsg: 'লাইভ সিরিয়াল দেখতে backend/.env-এ ডাটাবেস পাসওয়ার্ড যোগ করুন।',
    branchesTitle: 'আমাদের শাখাসমূহ',
    branchesSub: 'সব শাখায় একটিই গ্লোবাল MRN নম্বর',
    footer: 'হাসপাতাল টেক · এই ডেমোর সব রোগীর তথ্য ও রিপোর্ট কাল্পনিক।',
  },
} as const;

export default function HomePage() {
  const { user } = useAuth();
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [branches, setBranches] = useState<Branch[]>([]);
  const { doctors, connected } = useLiveQueue();
  const t = COPY[lang];

  useEffect(() => {
    void apiFetch<{ branches: Branch[] }>('/api/branches')
      .then((res) => setBranches(res.branches))
      .catch(() => setBranches([]));
  }, []);

  const fastestDoctor =
    doctors.length > 0
      ? [...doctors]
          .filter((d) => !d.emergencyMessage)
          .sort((a, b) => a.estimatedWaitMin - b.estimatedWaitMin)[0] ?? doctors[0]
      : null;

  return (
    <div className={`min-h-screen bg-canvas flex flex-col ${lang === 'bn' ? 'font-bn' : ''}`}>
      <header className="border-b border-line bg-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/">
            <BrandLogo subtitle={lang === 'bn' ? 'ডায়াগনস্টিক ও কেয়ার' : 'Hospital & Diagnostics'} />
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3 text-sm">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-brand"
              aria-label="Toggle language"
            >
              <Languages className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <Link href="/queue" className="text-muted hover:text-ink font-medium hidden sm:inline">
              {t.liveQueue}
            </Link>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink font-medium hidden md:inline"
            >
              {t.apiDocs}
            </a>
            {user ? (
              <Link
                href={roleHomePath(user.role)}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-hover"
              >
                {t.openWorkspace}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-hover"
              >
                {t.signIn}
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
              {connected ? t.streamOn : t.streamOff}
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-ink leading-[1.15]">
              {t.headline}
            </h1>

            <p className="text-base text-muted max-w-2xl leading-relaxed">{t.sub}</p>

            {fastestDoctor && (
              <div className="inline-flex flex-wrap items-center gap-2 rounded-md border border-teal-200 bg-brand-soft px-3.5 py-2 text-xs text-ink">
                <Clock className="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
                <span className="font-semibold text-brand">{t.fastestLabel}:</span>
                <span className="font-medium">{fastestDoctor.doctorName}</span>
                <span className="text-muted">({fastestDoctor.branchName})</span>
                <span className="font-mono font-semibold tabular text-brand">
                  ~{fastestDoctor.estimatedWaitMin}m
                </span>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={user?.role === 'PATIENT' ? '/patient' : '/login'}
                className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                {t.bookBtn}
              </Link>
              <Link
                href="/queue"
                className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-subtle"
              >
                <Tv className="h-4 w-4 text-brand" aria-hidden="true" />
                {t.tvBtn}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg border border-line bg-surface divide-y divide-line">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-ink">{t.snapshot}</span>
              <Link href="/queue" className="text-xs font-medium text-brand hover:underline">
                {t.fullTv}
              </Link>
            </div>
            {doctors.length === 0 ? (
              <div className="px-4 py-8 text-sm text-muted text-center">{t.offlineMsg}</div>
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

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-ink">{t.branchesTitle}</h2>
            <span className="text-xs text-muted">{t.branchesSub}</span>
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
              <h3 className="text-sm font-semibold text-ink">Zero-PII Live Queue + Chime</h3>
              <p className="text-xs text-muted mt-1">
                Waiting-room screens stream serials, rolling ETAs, and optional call chimes without
                exposing patient names or phone numbers.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface py-5 px-4 sm:px-6 text-center text-xs text-muted font-bn">
        {t.footer}
      </footer>
    </div>
  );
}
