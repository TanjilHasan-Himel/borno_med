'use client';

import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarCheck,
  Clock,
  FlaskConical,
  Languages,
  Lock,
  ReceiptText,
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
    subtitle: 'Hospital & Diagnostics',
    liveQueue: 'Live Queue',
    apiDocs: 'API Docs',
    openWorkspace: 'Open Workspace',
    signIn: 'Sign in',
    streamOn: 'Live SSE queue connected',
    streamOff: '3 Dhaka branches · Global MRN',
    headline: 'Trusted hospital queues, unified records, and verified lab reports.',
    sub: 'One cohesive system across every branch — double-booking-proof appointments, instant serial updates without refreshing, emergency schedule alerts, and tamper-evident billing.',
    bookBtn: 'Book Appointment',
    tvBtn: 'Live Queue Board',
    fastestLabel: 'Fastest available now',
    snapshot: 'Now Serving Snapshot',
    fullTv: 'Open TV mode',
    offlineMsg: 'Live room serials will appear here once the center stream connects.',
    stats: [
      ['Branches', 'Active diagnostic centers'],
      ['Doctors', 'Live chamber schedules'],
      ['Open Slots', 'Bookable today'],
      ['Zero PII', 'On public TV boards'],
    ],
    howEyebrow: 'How it works',
    howTitle: 'Healthcare operations, minus the chaos',
    bento1Title: 'Appointments that never double-book',
    bento1Body:
      'PostgreSQL row locks and a partial unique index guarantee one confirmed serial per slot even if 10 people click simultaneously.',
    bento1Left: '10 parallel clicks',
    bento1Right: '1 × 201 · 9 × 409',
    bento2Title: 'Live serial board + optional call chime',
    bento2Body:
      'Doctors advance the queue in one click; lobby screens and patient phones update over SSE with rolling ETA and zero patient names exposed.',
    bento2Meta: 'Room 204 · Panthapath',
    bento2Sub: 'Zero name / phone leaked on TV',
    bento3Title: 'Optimistic-locked lab report review',
    bento3Body:
      'Version checks stop silent overwrites (409 Conflict). Draft results stay hidden until a separate pathologist approves and triggers alerts.',
    bento4Title: 'Append-only BDT billing ledger',
    bento4Body:
      'Partial payments, capped discounts with reasons, and validated refunds — server-derived balances with DB immutability triggers.',
    bento4Left: 'PAYMENT + REFUND',
    bento4Right: 'Immutable trigger',
    branchesTitle: 'Diagnostic Branches',
    branchesSub: 'One global patient MRN across Dhaka',
    footer: 'হাসপাতাল টেক · All patient records, doctors, and reports in this demo are fictional.',
  },
  bn: {
    subtitle: 'ডায়াগনস্টিক ও কেয়ার',
    liveQueue: 'লাইভ সিরিয়াল',
    apiDocs: 'এপিআই ডক্স',
    openWorkspace: 'ওয়ার্কস্পেস',
    signIn: 'লগইন',
    streamOn: 'লাইভ SSE সিরিয়াল চালু আছে',
    streamOff: '৩টি ঢাকা শাখা · একক MRN',
    headline: 'হাসপাতাল সিরিয়াল, রোগীর রেকর্ড ও ল্যাব রিপোর্টের নির্ভরযোগ্য সমাধান।',
    sub: 'সব শাখায় একই সিস্টেম — ডাবল-বুকিং প্রতিরোধ, রিফ্রেশ ছাড়াই লাইভ সিরিয়াল, জরুরি সময়সূচি অ্যালার্ট এবং নিরাপদ বিলিং লেজার।',
    bookBtn: 'অ্যাপয়েন্টমেন্ট নিন',
    tvBtn: 'লাইভ টিভি বোর্ড',
    fastestLabel: 'এখন সবচেয়ে কম অপেক্ষা',
    snapshot: 'এখন চলছে (লাইভ)',
    fullTv: 'টিভি মোড',
    offlineMsg: 'লাইভ সংযোগ চালু হলেই রুমভিত্তিক সিরিয়াল এখানে দেখা যাবে।',
    stats: [
      ['শাখা', 'সক্রিয় ডায়াগনস্টিক সেন্টার'],
      ['ডাক্তার', 'লাইভ চেম্বার শিডিউল'],
      ['খালি স্লট', 'আজ বুক করা যাবে'],
      ['জিরো PII', 'পাবলিক টিভি বোর্ডে নিরাপদ'],
    ],
    howEyebrow: 'কীভাবে কাজ করে',
    howTitle: 'স্বাস্থ্যসেবা পরিচালনা, আরও সহজ ও নির্ভরযোগ্য',
    bento1Title: 'ডাবল-বুকিং মুক্ত অ্যাপয়েন্টমেন্ট',
    bento1Body:
      'একই স্লটে ১০ জন একসাথে বুক করলেও PostgreSQL রো-লক ও ইউনিক ইনডেক্সের কারণে ঠিক একজনই সিরিয়াল পাবে।',
    bento1Left: 'একসাথে ১০টি ক্লিক',
    bento1Right: '১ সফল · ৯ কনফ্লিক্ট',
    bento2Title: 'লাইভ সিরিয়াল বোর্ড ও কল চাইম',
    bento2Body:
      'ডাক্তার এক ক্লিকে কল করলেই টিভি বোর্ড ও রোগীর স্ক্রিন আপডেট হয় — রোগীর নাম বা ফোন প্রকাশ ছাড়াই।',
    bento2Meta: 'রুম ২০৪ · পান্থপথ',
    bento2Sub: 'টিভি বোর্ডে নাম বা ফোন নেই',
    bento3Title: 'অপ্টিমিস্টিক লক ল্যাব রিভিউ',
    bento3Body:
      'একসাথে দুইজন এডিট করলে ওভাররাইট না হয়ে 409 কনফ্লিক্ট দেখায়; প্যাথলজিস্ট অনুমোদনের আগে ড্রাফট লুকানো থাকে।',
    bento4Title: 'অপরিবর্তনীয় বিলিং লেজার (৳)',
    bento4Body:
      'আংশিক পেমেন্ট, কারণসহ ডিসকাউন্ট সীমা এবং রিফান্ড — সব ব্যালেন্স সার্ভার থেকে হিসাব হয়।',
    bento4Left: 'পেমেন্ট + রিফান্ড',
    bento4Right: 'অপরিবর্তনীয় ট্রিগার',
    branchesTitle: 'আমাদের শাখাসমূহ',
    branchesSub: 'সব শাখায় একই গ্লোবাল MRN',
    footer: 'হাসপাতাল টেক · এই ডেমোর সব রোগীর তথ্য ও রিপোর্ট সম্পূর্ণ কাল্পনিক।',
  },
} as const;

const BN_BRANCH_META: Record<string, { name: string; address: string }> = {
  PAN: { name: 'পান্থপথ সেন্টার', address: '১৪তম তলা, পান্থপথ সিগন্যাল, ঢাকা ১২০৫' },
  DHA: { name: 'ধানমন্ডি ক্লিনিক', address: 'রোড ২৭, ধানমন্ডি, ঢাকা ১২০৯' },
  UTT: { name: 'উত্তরা ডায়াগনস্টিকস', address: 'সেক্টর ৭, জসিমউদ্দিন অ্যাভিনিউ, উত্তরা ১২৩০' },
};

const LAB_STEPS = ['ORDERED', 'COLLECTED', 'PROCESSING', 'PENDING_REVIEW', 'APPROVED'] as const;

export default function HomePage() {
  const { user } = useAuth();
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [branches, setBranches] = useState<Branch[]>([]);
  const { doctors, connected } = useLiveQueue();
  const t = COPY[lang];
  const isBn = lang === 'bn';

  useEffect(() => {
    void apiFetch<{ branches: Branch[] }>('/api/branches')
      .then((res) => setBranches(res.branches))
      .catch(() => setBranches([]));
  }, []);

  const displayBranches =
    branches.length > 0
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
        ];

  const totalDoctors = displayBranches.reduce((s, b) => s + Number(b.active_doctors ?? 0), 0);
  const totalOpenSlots = displayBranches.reduce((s, b) => s + Number(b.open_slots_today ?? 0), 0);

  const fastestDoctor =
    doctors.length > 0
      ? [...doctors]
          .filter((d) => !d.emergencyMessage)
          .sort((a, b) => a.estimatedWaitMin - b.estimatedWaitMin)[0] ?? doctors[0]
      : null;

  return (
    <div className={`min-h-screen bg-canvas flex flex-col ${isBn ? 'font-bn' : ''}`}>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" aria-label="হাসপাতাল টেক Home">
            <BrandLogo subtitle={t.subtitle} />
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-2 sm:gap-3 text-sm shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'en' ? 'bn' : 'en'))}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-subtle px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-ink hover:border-brand transition-colors whitespace-nowrap"
              aria-label="Toggle language"
            >
              <Languages className="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
              {isBn ? 'EN' : 'বাংলা'}
            </button>
            <Link
              href="/queue"
              className="text-muted hover:text-ink font-medium hidden sm:inline px-2 whitespace-nowrap"
            >
              {t.liveQueue}
            </Link>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink font-medium hidden md:inline px-2 whitespace-nowrap"
            >
              {t.apiDocs}
            </a>
            <Link
              href={user ? roleHomePath(user.role) : '/login'}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full bg-brand pl-3 sm:pl-4 pr-1.5 sm:pr-2 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap"
            >
              <span>{user ? t.openWorkspace : t.signIn}</span>
              <span className="h-6 w-6 rounded-full bg-white text-brand flex items-center justify-center shrink-0">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="hero-glow border-b border-line/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-12 sm:pt-16 sm:pb-14 space-y-10">
            <div className="grid lg:grid-cols-12 gap-8 items-start">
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

                <h1
                  className={`text-3xl sm:text-5xl font-bold text-ink text-balance ${
                    isBn
                      ? 'tracking-normal leading-[1.35] sm:leading-[1.32]'
                      : 'tracking-tight leading-[1.15]'
                  }`}
                >
                  {t.headline}
                </h1>

                <p className={`text-base text-muted max-w-2xl ${isBn ? 'leading-[1.75]' : 'leading-relaxed'}`}>
                  {t.sub}
                </p>

                {fastestDoctor && (
                  <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-teal-200 bg-brand-soft px-3.5 py-1.5 text-xs text-ink">
                    <Clock className="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-brand">{t.fastestLabel}:</span>
                    <span className="font-medium">{fastestDoctor.doctorName}</span>
                    <span className="text-muted">({fastestDoctor.branchName})</span>
                    <span className="font-mono font-semibold tabular text-brand">
                      ~{fastestDoctor.estimatedWaitMin}m
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href={user?.role === 'PATIENT' ? '/patient' : '/login'}
                    className="inline-flex items-center gap-2.5 rounded-full bg-brand pl-5 pr-2 py-2 text-sm font-semibold text-white hover:bg-brand-hover transition-colors whitespace-nowrap"
                  >
                    <CalendarCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.bookBtn}</span>
                    <span className="h-6 w-6 rounded-full bg-white text-brand flex items-center justify-center shrink-0">
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                  <Link
                    href="/queue"
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:border-brand transition-colors whitespace-nowrap"
                  >
                    <Tv className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                    {t.tvBtn}
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-line bg-surface overflow-hidden">
                <div className="px-4 py-3 border-b border-line bg-subtle/60 flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink">{t.snapshot}</span>
                  <Link
                    href="/queue"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                  >
                    {t.fullTv}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                {doctors.length === 0 ? (
                  <div className="px-5 py-10 text-sm text-muted text-center">
                    {t.offlineMsg}
                  </div>
                ) : (
                  <div className="divide-y divide-line">
                    {doctors.slice(0, 4).map((doc) => (
                      <div
                        key={doc.doctorId}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink truncate">{doc.doctorName}</p>
                          <p className="text-xs text-muted truncate">
                            {doc.branchName} · {doc.roomNo}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-lg font-bold text-brand tabular leading-none">
                            {doc.nowServingSerial
                              ? `#${String(doc.nowServingSerial).padStart(2, '0')}`
                              : '—'}
                          </p>
                          <p className="text-[11px] text-muted mt-0.5 tabular">
                            {doc.waitingCount + doc.bookedCount} ahead · ~{doc.estimatedWaitMin}m
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-surface grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-line overflow-hidden">
              {[
                { val: String(displayBranches.length), idx: 0 },
                { val: String(totalDoctors), idx: 1 },
                { val: String(totalOpenSlots), idx: 2 },
                { val: '100%', idx: 3 },
              ].map((stat) => (
                <div key={stat.idx} className="px-5 py-4 text-center">
                  <p className="font-mono text-2xl sm:text-3xl font-bold text-brand tabular leading-none">
                    {stat.val}
                  </p>
                  <p className="text-xs font-semibold text-ink mt-1.5">{t.stats[stat.idx][0]}</p>
                  <p className="text-[11px] text-muted">{t.stats[stat.idx][1]}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-14">
          <section className="space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                {t.howEyebrow}
              </p>
              <h2
                className={`text-2xl sm:text-3xl font-bold text-ink text-balance ${
                  isBn ? 'tracking-normal leading-[1.35]' : 'tracking-tight'
                }`}
              >
                {t.howTitle}
              </h2>
            </div>

            <div className="grid md:grid-cols-12 gap-4 items-stretch">
              <article className="md:col-span-5 rounded-xl border border-line bg-brand-soft/60 p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface border border-teal-200 text-brand">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className={`text-lg font-bold text-ink ${isBn ? 'leading-[1.4]' : ''}`}>
                    {t.bento1Title}
                  </h3>
                  <p className={`text-sm text-muted ${isBn ? 'leading-[1.7]' : 'leading-relaxed'}`}>
                    {t.bento1Body}
                  </p>
                </div>
                <div className="rounded-lg border border-teal-200/80 bg-surface px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs min-h-[44px]">
                  <span className="text-muted">{t.bento1Left}</span>
                  <span className="font-mono font-semibold text-emerald-700 whitespace-nowrap">
                    {t.bento1Right}
                  </span>
                </div>
              </article>

              <article className="md:col-span-7 rounded-xl border border-line bg-surface p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Tv className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className={`text-lg font-bold text-ink ${isBn ? 'leading-[1.4]' : ''}`}>
                    {t.bento2Title}
                  </h3>
                  <p className={`text-sm text-muted max-w-xl ${isBn ? 'leading-[1.7]' : 'leading-relaxed'}`}>
                    {t.bento2Body}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-subtle px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-2xl font-bold text-brand tabular">#04</span>
                    <div className="text-xs">
                      <p className="font-semibold text-ink">{t.bento2Meta}</p>
                      <p className="text-muted">{t.bento2Sub}</p>
                    </div>
                  </div>
                  <Link
                    href="/queue"
                    className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover whitespace-nowrap"
                  >
                    <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.fullTv}
                  </Link>
                </div>
              </article>

              <article className="md:col-span-7 rounded-xl border border-line bg-surface p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                    <FlaskConical className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className={`text-lg font-bold text-ink ${isBn ? 'leading-[1.4]' : ''}`}>
                    {t.bento3Title}
                  </h3>
                  <p className={`text-sm text-muted max-w-xl ${isBn ? 'leading-[1.7]' : 'leading-relaxed'}`}>
                    {t.bento3Body}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-y-2 gap-x-1.5 text-[11px] font-mono min-h-[44px]">
                  {LAB_STEPS.map((step, i) => (
                    <span key={step} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {i > 0 && <span className="text-muted">→</span>}
                      <span
                        className={`rounded border px-2 py-1 ${
                          step === 'APPROVED'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold'
                            : step === 'PENDING_REVIEW'
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-line bg-subtle text-muted'
                        }`}
                      >
                        {step}
                      </span>
                    </span>
                  ))}
                </div>
              </article>

              <article className="md:col-span-5 rounded-xl border border-line bg-subtle p-6 flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-surface border border-line text-brand">
                    <ReceiptText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <h3 className={`text-lg font-bold text-ink ${isBn ? 'leading-[1.4]' : ''}`}>
                    {t.bento4Title}
                  </h3>
                  <p className={`text-sm text-muted ${isBn ? 'leading-[1.7]' : 'leading-relaxed'}`}>
                    {t.bento4Body}
                  </p>
                </div>
                <div className="rounded-lg border border-line bg-surface px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs min-h-[44px]">
                  <span className="font-mono text-muted whitespace-nowrap">{t.bento4Left}</span>
                  <span className="font-semibold text-ink whitespace-nowrap">{t.bento4Right}</span>
                </div>
              </article>
            </div>
          </section>

          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">{t.branchesTitle}</h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                {t.branchesSub}
              </span>
            </div>
            <div className="grid sm:grid-cols-3 gap-4">
              {displayBranches.map((branch) => {
                const docCount = Number(branch.active_doctors ?? 0);
                const openCount = Number(branch.open_slots_today ?? 0);
                const localized = isBn ? BN_BRANCH_META[branch.code] : null;
                return (
                  <div
                    key={branch.id}
                    className="rounded-xl border border-line bg-surface p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-brand bg-brand-soft px-2 py-0.5 rounded">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {branch.code}
                      </span>
                      <span className="text-xs text-muted tabular">
                        {isBn
                          ? `${docCount} জন ডাক্তার`
                          : `${docCount} ${docCount === 1 ? 'doctor' : 'doctors'}`}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-ink">
                        {localized?.name ?? branch.name}
                      </h3>
                      <p className="text-xs text-muted mt-1">
                        {localized?.address ?? branch.address}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-line flex items-center justify-between text-xs">
                      <span className="font-mono text-muted">{branch.phone}</span>
                      <span className="font-medium text-ink tabular">
                        {isBn ? `${openCount}টি স্লট খালি` : `${openCount} open today`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-line bg-surface py-5 px-4 sm:px-6 text-center text-xs text-muted font-bn">
        {t.footer}
      </footer>
    </div>
  );
}
