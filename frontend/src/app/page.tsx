'use client';

import {
  Activity,
  ArrowRight,
  Building2,
  FileCheck2,
  ShieldCheck,
  Sparkles,
  Tv,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { roleHomePath, roleLabel } from '@/lib/format';
import { useLiveQueue } from '@/lib/use-live-queue';
import type { Branch } from '@/lib/types';

const COPY = {
  en: {
    eyebrow: '3 Dhaka Branches · Unified MRN & Real-Time Queue',
    navQueue: 'Live Queue',
    navBranches: 'Branches',
    navDocs: 'API Docs',
    signIn: 'Sign in',
    switchUser: 'Switch user',
    dashboardPrefix: 'My Dashboard',
    headline: 'Trusted diagnostic care, unified across every branch.',
    lead: 'One patient record from reception to lab sign-off. Book race-free doctor serials, follow live room queues without refreshing, and download verified reports anywhere in Dhaka.',
    primaryCta: 'Book a consultation',
    secondaryCta: 'Open live queue board',
    quick: [
      ['New patient onboarding', 'Single global MRN with age, blood group & allergies', '/login'],
      ['Live serial & ETA', 'Silent TV board with optional room call chime', '/queue'],
      ['Verified lab reports', 'Printable A4 reports after pathologist review', '/patient'],
      ['Branch operations', 'Cross-branch lookup, vitals slip & audit trail', '/reception'],
    ],
    sec1Badge: 'Panthapath · Dhanmondi · Uttara',
    sec1Title: 'Built like a real diagnostic network, not a spreadsheet.',
    sec1Body:
      'Patients visiting Panthapath, Dhanmondi, or Uttara never re-register. Their MRN, consultation slips (NEW or FOLLOW-UP), triage vitals (BP, pulse, weight, temperature), and previous approved lab reports travel with them automatically.',
    sec1Points: [
      'Row-locked booking prevents double serials under simultaneous load.',
      'Auto-detected FOLLOW-UP slip when revisiting the same physician within 30 days.',
      'Emergency schedule delays notify every affected patient in one transaction.',
    ],
    sec2Badge: 'Pathologist Signed · Audit Locked',
    sec2Title: 'From sample collection to signed pathology report.',
    sec2Body:
      'Each diagnostic order moves through a strict server-enforced workflow: sample collection, processing, review, and pathologist approval. Optimistic version locking blocks accidental overwrites when multiple staff work simultaneously.',
    sec2Points: [
      'Draft values stay hidden from patients until formally approved.',
      'Separation of duties prevents technicians from approving their own entries.',
      'Every change writes an immutable before/after entry in the audit log.',
    ],
    queueTitle: 'Live room availability',
    queueLink: 'Full waiting room view',
    queueStandby: 'Live room feed is on standby while the center server connects.',
    branchesTitle: 'Dhaka diagnostic branches',
    liveLabel: 'Live',
    standbyLabel: 'Standby',
    heroBadgeTop: 'Live chamber sync',
    heroBadgeTitle: 'Single Global MRN + QR Verified Reports',
    heroBadgeSub: 'Instant role-scoped updates without refreshing',
    footerSub: 'BD Diagnostic Center',
    footerNote: 'BD Diagnostic Center · Fictional patient data for technical assessment.',
  },
  bn: {
    eyebrow: 'ঢাকার ৩টি শাখা · একক MRN ও লাইভ সিরিয়াল সিস্টেম',
    navQueue: 'লাইভ সিরিয়াল',
    navBranches: 'শাখাসমূহ',
    navDocs: 'এপিআই ডক্স',
    signIn: 'সাইন ইন',
    switchUser: 'অ্যাকাউন্ট বদলান',
    dashboardPrefix: 'ড্যাশবোর্ড',
    headline: 'প্রতিটি শাখায় একই নির্ভরযোগ্য ডায়াগনস্টিক সেবা।',
    lead: 'রিসেপশন থেকে ল্যাব রিপোর্ট অনুমোদন পর্যন্ত একক রোগীর রেকর্ড। ডাবল-বুকিং মুক্ত সিরিয়াল নিন, রিফ্রেশ ছাড়াই লাইভ বোর্ড দেখুন এবং যাচাইকৃত রিপোর্ট প্রিন্ট করুন।',
    primaryCta: 'ডাক্তার দেখাতে বুক করুন',
    secondaryCta: 'লাইভ সিরিয়াল বোর্ড',
    quick: [
      ['নতুন রোগী অনবোর্ডিং', 'বয়স, রক্তের গ্রুপ ও অ্যালার্জিসহ একক MRN', '/login'],
      ['লাইভ সিরিয়াল ও ETA', 'রুমভিত্তিক সিরিয়াল বোর্ড ও কল চাইম', '/queue'],
      ['যাচাইকৃত ল্যাব রিপোর্ট', 'প্যাথলজিস্ট অনুমোদনের পর প্রিন্টযোগ্য রিপোর্ট', '/patient'],
      ['শাখা পরিচালনা', 'স্লিপ, ভাইটালস ও অডিট ট্রেইল এক জায়গায়', '/reception'],
    ],
    sec1Badge: 'পান্থপথ · ধানমন্ডি · উত্তরা',
    sec1Title: 'স্প্রেডশিট নয়, বাস্তব ডায়াগনস্টিক নেটওয়ার্ক।',
    sec1Body:
      'পান্থপথ, ধানমন্ডি বা উত্তরা — যেকোনো শাখায় একবার নিবন্ধন করলেই রোগীর MRN, ভিজিট স্লিপ (নতুন বা ফলো-আপ), ভাইটালস (BP, পালস, ওজন, তাপমাত্রা) এবং পুরোনো রিপোর্ট স্বয়ংক্রিয়ভাবে পাওয়া যায়।',
    sec1Points: [
      'একসাথে অনেকেই বুক করলেও PostgreSQL লক ডাবল-বুকিং বন্ধ করে।',
      '৩০ দিনের মধ্যে একই ডাক্তারের কাছে গেলে স্লিপ স্বয়ংক্রিয়ভাবে ফলো-আপ হয়।',
      'ডাক্তারের জরুরি পরিবর্তনে প্রভাবিত সব রোগীকে একসাথে অ্যালার্ট পাঠানো হয়।',
    ],
    sec2Badge: 'প্যাথলজিস্ট স্বাক্ষরিত · অডিট লকড',
    sec2Title: 'নমুনা সংগ্রহ থেকে স্বাক্ষরিত প্যাথলজি রিপোর্ট।',
    sec2Body:
      'প্রতিটি টেস্ট নির্ধারিত ধাপে এগোয় — সংগ্রহ, প্রসেসিং, রিভিউ এবং প্যাথলজিস্ট অনুমোদন। ভার্সন লক থাকার কারণে দুইজন একসাথে কাজ করলেও তথ্য ওভাররাইট হয় না।',
    sec2Points: [
      'অনুমোদনের আগে ড্রাফট মান রোগীর কাছে লুকানো থাকে।',
      'যিনি ফলাফল এন্ট্রি করেন, তিনি নিজে সেটি অনুমোদন করতে পারেন না।',
      'প্রতিটি পরিবর্তনের আগে ও পরের তথ্য অডিট লগে সংরক্ষিত থাকে।',
    ],
    queueTitle: 'এখন রুমের অবস্থা',
    queueLink: 'সম্পূর্ণ টিভি বোর্ড',
    queueStandby: 'ক্লিনিক সার্ভারের সাথে সংযোগ হলেই লাইভ সিরিয়াল এখানে দেখা যাবে।',
    branchesTitle: 'আমাদের ঢাকা শাখাসমূহ',
    liveLabel: 'লাইভ',
    standbyLabel: 'অপেক্ষমাণ',
    heroBadgeTop: 'লাইভ চেম্বার সিঙ্ক',
    heroBadgeTitle: 'একক MRN ও QR যাচাইকৃত রিপোর্ট',
    heroBadgeSub: 'রিলোড ছাড়াই রিয়েল-টাইম আপডেট',
    footerSub: 'বিডি ডায়াগনস্টিক সেন্টার',
    footerNote: 'বিডি ডায়াগনস্টিক সেন্টার · কারিগরি মূল্যায়নের জন্য কাল্পনিক রোগীর তথ্য ব্যবহৃত।',
  },
} as const;

const QUICK_ICONS = [UserPlus, Tv, FileCheck2, Building2];

const BN_BRANCH_META: Record<string, { name: string; address: string }> = {
  PAN: { name: 'পান্থপথ সেন্টার', address: '১৪তম তলা, পান্থপথ সিগন্যাল, ঢাকা ১২০৫' },
  DHA: { name: 'ধানমন্ডি ক্লিনিক', address: 'রোড ২৭, ধানমন্ডি, ঢাকা ১২০৯' },
  UTT: { name: 'উত্তরা ডায়াগনস্টিকস', address: 'সেক্টর ৭, জসিমউদ্দিন অ্যাভিনিউ, উত্তরা ১২৩০' },
};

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
            id: 'pan',
            code: 'PAN',
            name: 'Panthapath Center',
            address: '14th Floor, Panthapath Signal, Dhaka 1205',
            phone: '02-55011220',
            active_doctors: 2,
            open_slots_today: 0,
          },
          {
            id: 'dha',
            code: 'DHA',
            name: 'Dhanmondi Clinic',
            address: 'Road 27, Dhanmondi, Dhaka 1209',
            phone: '02-55011221',
            active_doctors: 1,
            open_slots_today: 0,
          },
          {
            id: 'utt',
            code: 'UTT',
            name: 'Uttara Diagnostics',
            address: 'Sector 7, Jashimuddin Ave, Uttara, Dhaka 1230',
            phone: '02-55011222',
            active_doctors: 1,
            open_slots_today: 0,
          },
        ];

  return (
    <div className={`min-h-screen bg-canvas text-ink flex flex-col ${isBn ? 'font-bn' : ''}`}>
      <header className="sticky top-0 z-30 bg-canvas/90 backdrop-blur-md border-b border-line/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between gap-4">
          <Link href="/" aria-label="BD Diagnostic Center Home">
            <BrandLogo size="lg" subtitle={isBn ? 'বিডি ডায়াগনস্টিক সেন্টার' : 'BD Diagnostic Center'} />
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-3 sm:gap-5 text-sm">
            <Link
              href="/queue"
              className="text-muted hover:text-brand hidden sm:inline whitespace-nowrap transition-colors"
            >
              {t.navQueue}
            </Link>
            <a
              href="#branches"
              className="text-muted hover:text-brand hidden md:inline whitespace-nowrap transition-colors"
            >
              {t.navBranches}
            </a>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-brand hidden md:inline whitespace-nowrap transition-colors"
            >
              {t.navDocs}
            </a>
            <button
              type="button"
              onClick={() => setLang((p) => (p === 'en' ? 'bn' : 'en'))}
              className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:border-brand/50 hover:text-brand transition-colors whitespace-nowrap"
            >
              {isBn ? 'EN' : 'বাংলা'}
            </button>
            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="hidden sm:inline-flex rounded-full border border-line bg-surface px-3.5 py-2 text-xs font-medium text-muted hover:text-ink transition-colors whitespace-nowrap"
                >
                  {t.switchUser}
                </Link>
                <Link
                  href={roleHomePath(user.role)}
                  className="rounded-full bg-gradient-to-r from-[#0C4E46] to-[#13796B] text-white px-5 py-2 text-sm font-semibold shadow-sm hover:shadow-md hover:from-[#093D37] hover:to-[#0E5E53] transition-all whitespace-nowrap"
                >
                  {t.dashboardPrefix} ({roleLabel(user.role)})
                </Link>
              </div>
            ) : (
              <Link
                href="/login"
                className="rounded-full bg-gradient-to-r from-[#0C4E46] to-[#13796B] text-white px-5 py-2 text-sm font-semibold shadow-sm hover:shadow-md hover:from-[#093D37] hover:to-[#0E5E53] transition-all whitespace-nowrap"
              >
                {t.signIn}
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Atmospheric radial hero with soft organic shapes & live diagnostic card */}
        <section className="relative overflow-hidden hero-ambient-wash">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-8 h-72 w-72 rounded-full bg-[#148576]/15 blur-3xl animate-float-slow"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-4 -left-16 h-64 w-64 rounded-full bg-[#0C4E46]/10 blur-3xl animate-float-slow"
          />

          <div className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-16 sm:pt-14 sm:pb-24">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-6 space-y-6 animate-fade-up">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#0C4E46]/20 bg-surface/90 px-4 py-1.5 text-xs font-medium text-brand shadow-sm">
                  <span className="h-2 w-2 rounded-full bg-emerald-600 animate-live-dot" aria-hidden="true" />
                  <span>{t.eyebrow}</span>
                </div>

                <h1
                  className={`text-4xl sm:text-6xl font-semibold text-ink ${
                    isBn
                      ? 'font-bn font-normal leading-[1.38] sm:leading-[1.34] tracking-normal'
                      : 'leading-[1.08] sm:leading-[1.06] tracking-[-0.03em]'
                  }`}
                >
                  {t.headline}
                </h1>

                <p
                  className={`text-base sm:text-lg text-muted max-w-xl ${
                    isBn ? 'leading-[1.8]' : 'leading-relaxed'
                  }`}
                >
                  {t.lead}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    href={user?.role === 'PATIENT' ? '/patient' : '/login'}
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0C4E46] to-[#13796B] text-white px-7 py-3.5 text-sm font-semibold shadow-md shadow-teal-950/15 hover:shadow-lg hover:from-[#093D37] hover:to-[#0E5E53] transition-all whitespace-nowrap"
                  >
                    <span>{t.primaryCta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/queue"
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-6 py-3.5 text-sm font-semibold text-ink shadow-sm hover:border-brand/40 hover:text-brand transition-all whitespace-nowrap"
                  >
                    <Activity className="h-4 w-4 text-brand" aria-hidden="true" />
                    <span>{t.secondaryCta}</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6 relative">
                {/* Soft decorative gradient halo behind hero frame */}
                <div
                  aria-hidden="true"
                  className="absolute -inset-3 rounded-[48px] bg-gradient-to-tr from-[#0C4E46]/15 via-transparent to-[#148576]/15 blur-xl"
                />
                <div className="relative group aspect-[16/11] w-full overflow-hidden rounded-[32px] sm:rounded-tl-[64px] sm:rounded-tr-[28px] sm:rounded-bl-[28px] sm:rounded-br-[64px] bg-subtle shadow-2xl shadow-teal-950/15 ring-1 ring-black/5">
                  <img
                    src="/images/mri-diagnostic.jpg"
                    alt="Physician tending to a patient beside a Siemens diagnostic MRI scanner"
                    className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#08221e]/55 via-transparent to-transparent"
                  />

                  {/* Top floating live indicator pill */}
                  <div className="absolute top-4 left-4 inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur px-3.5 py-1.5 text-xs font-semibold text-ink shadow-md">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        connected ? 'bg-emerald-600 animate-live-dot' : 'bg-amber-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {t.heroBadgeTop} · {doctors.length || 4} {isBn ? 'চেম্বার' : 'chambers'}
                    </span>
                  </div>

                  {/* Bottom floating diagnostic glass card */}
                  <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-sm rounded-2xl bg-white/95 backdrop-blur-md p-3.5 shadow-lg ring-1 ring-black/5 animate-float-slow">
                    <div className="flex items-start gap-3">
                      <span className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#0C4E46] to-[#148576] text-white flex items-center justify-center shrink-0">
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-ink leading-snug">
                          {t.heroBadgeTitle}
                        </p>
                        <p className="text-[11px] text-muted mt-0.5 leading-snug">
                          {t.heroBadgeSub}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Soft rounded quick-action cards with icon circles */}
        <section className="bg-gradient-to-b from-subtle/90 to-canvas py-12">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {t.quick.map(([title, desc, href], idx) => {
              const Icon = QUICK_ICONS[idx] ?? Sparkles;
              return (
                <Link
                  key={title}
                  href={href}
                  className="group rounded-2xl border border-line/80 bg-surface p-5 shadow-sm hover:shadow-lg hover:border-brand/35 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="h-10 w-10 rounded-full bg-brand-soft text-brand flex items-center justify-center group-hover:bg-brand group-hover:text-white transition-colors">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-muted group-hover:text-brand group-hover:translate-x-1 transition-all shrink-0"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="block text-base font-semibold text-ink group-hover:text-brand transition-colors">
                      {title}
                    </span>
                    <p className="text-sm text-muted leading-snug">{desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Live serial snapshot inside a clean rounded container */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-18 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2
              className={`text-2xl sm:text-3xl font-semibold text-ink ${
                isBn ? 'font-bn font-normal leading-[1.35]' : 'tracking-tight'
              }`}
            >
              {t.queueTitle}
            </h2>
            <div className="flex items-center gap-4 text-sm">
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1 text-xs font-medium text-muted">
                <span
                  className={`h-2 w-2 rounded-full ${
                    connected ? 'bg-emerald-600 animate-live-dot' : 'bg-stone-400'
                  }`}
                  aria-hidden="true"
                />
                {connected ? t.liveLabel : t.standbyLabel}
              </span>
              <Link href="/queue" className="font-semibold text-brand hover:underline">
                {t.queueLink}
              </Link>
            </div>
          </div>

          {doctors.length === 0 ? (
            <div className="rounded-2xl border border-line bg-surface p-8 text-sm text-muted">
              {t.queueStandby}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-sm">
              <table className="w-full text-sm text-left">
                <thead className="bg-subtle/70">
                  <tr className="border-b border-line text-muted text-xs">
                    <th className="py-3.5 px-5 font-semibold">Physician</th>
                    <th className="py-3.5 px-4 font-semibold">Branch &amp; Room</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Serving</th>
                    <th className="py-3.5 px-4 font-semibold text-right">Ahead</th>
                    <th className="py-3.5 px-5 font-semibold text-right">Est. wait</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {doctors.map((doc) => (
                    <tr key={doc.doctorId} className="hover:bg-subtle/40 transition-colors">
                      <td className="py-4 px-5">
                        <Link
                          href={`/doctors/${doc.doctorId}`}
                          className="font-semibold text-ink hover:text-brand underline decoration-line underline-offset-4"
                        >
                          {doc.doctorName}
                        </Link>
                        <p className="text-xs text-muted mt-0.5">{doc.specialty}</p>
                      </td>
                      <td className="py-4 px-4 text-muted">
                        {doc.branchName} · {doc.roomNo}
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-semibold text-brand tabular">
                        {doc.nowServingSerial ? (
                          <span className="inline-flex rounded-full bg-brand-soft px-3 py-0.5">
                            #{String(doc.nowServingSerial).padStart(2, '0')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-4 px-4 text-right tabular text-ink">
                        {doc.waitingCount + doc.bookedCount}
                      </td>
                      <td className="py-4 px-5 text-right tabular text-muted">
                        ~{doc.estimatedWaitMin} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Split editorial feature 1 with rounded organic frame */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pb-16 sm:pb-24">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-6 relative group aspect-[4/3] overflow-hidden rounded-[28px] bg-subtle shadow-xl shadow-teal-950/10 ring-1 ring-black/5">
              <img
                src="/images/hospital-ext.jpg"
                alt="Sunlit modern medical center atrium with glass curtain wall and waiting lounge"
                className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
              />
              <span className="absolute bottom-4 left-4 rounded-full bg-white/95 backdrop-blur px-3.5 py-1.5 text-xs font-semibold text-ink shadow">
                {t.sec1Badge}
              </span>
            </div>
            <div className="lg:col-span-6 space-y-5">
              <h2
                className={`text-2xl sm:text-4xl font-semibold text-ink ${
                  isBn
                    ? 'font-bn font-normal leading-[1.38] sm:leading-[1.34] tracking-normal'
                    : 'leading-[1.15] sm:leading-[1.15] tracking-tight'
                }`}
              >
                {t.sec1Title}
              </h2>
              <p className={`text-base text-muted ${isBn ? 'leading-[1.8]' : 'leading-relaxed'}`}>
                {t.sec1Body}
              </p>
              <ul className="space-y-3 text-sm text-ink pt-1">
                {t.sec1Points.map((pt) => (
                  <li key={pt} className="flex items-start gap-3">
                    <span
                      className="mt-1.5 h-2 w-2 rounded-full bg-brand shrink-0"
                      aria-hidden="true"
                    />
                    <span className={isBn ? 'leading-[1.7]' : 'leading-relaxed'}>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Split editorial feature 2 with soft radial surface & rounded lab image */}
        <section className="bg-surface border-y border-line">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-14 items-center">
              <div className="lg:col-span-6 space-y-5 order-2 lg:order-1">
                <h2
                  className={`text-2xl sm:text-4xl font-semibold text-ink ${
                    isBn
                      ? 'font-bn font-normal leading-[1.38] sm:leading-[1.34] tracking-normal'
                      : 'leading-[1.15] sm:leading-[1.15] tracking-tight'
                  }`}
                >
                  {t.sec2Title}
                </h2>
                <p className={`text-base text-muted ${isBn ? 'leading-[1.8]' : 'leading-relaxed'}`}>
                  {t.sec2Body}
                </p>
                <ul className="space-y-3 text-sm text-ink pt-1">
                  {t.sec2Points.map((pt) => (
                    <li key={pt} className="flex items-start gap-3">
                      <span
                        className="mt-1.5 h-2 w-2 rounded-full bg-brand shrink-0"
                        aria-hidden="true"
                      />
                      <span className={isBn ? 'leading-[1.7]' : 'leading-relaxed'}>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-6 relative group aspect-[4/3] overflow-hidden rounded-[28px] bg-subtle shadow-xl shadow-teal-950/10 ring-1 ring-black/5 order-1 lg:order-2">
                <img
                  src="/images/lab-navy.jpg"
                  alt="Clinical laboratory specialist inspecting a pathology sample under a microscope"
                  className="w-full h-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
                />
                <span className="absolute bottom-4 left-4 rounded-full bg-white/95 backdrop-blur px-3.5 py-1.5 text-xs font-semibold text-ink shadow">
                  {t.sec2Badge}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Branch directory in soft rounded cards */}
        <section id="branches" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-6">
          <h2
            className={`text-2xl sm:text-3xl font-semibold text-ink ${
              isBn ? 'font-bn font-normal leading-[1.35]' : 'tracking-tight'
            }`}
          >
            {t.branchesTitle}
          </h2>
          <div className="grid md:grid-cols-3 gap-5">
            {displayBranches.map((branch) => {
              const localized = isBn ? BN_BRANCH_META[branch.code] : null;
              const docCount = Number(branch.active_doctors ?? 0);
              const openCount = Number(branch.open_slots_today ?? 0);
              return (
                <div
                  key={branch.id}
                  className="rounded-2xl border border-line bg-surface p-5 shadow-sm hover:shadow-md hover:border-brand/35 transition-all space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-soft px-3 py-0.5 font-mono text-xs font-semibold text-brand">
                      {branch.code}
                    </span>
                    <span className="text-xs font-medium text-ink tabular">
                      {isBn
                        ? `${docCount} জন ডাক্তার · ${openCount} খালি`
                        : `${docCount} ${docCount === 1 ? 'doctor' : 'doctors'} · ${openCount} open`}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-ink">
                      {localized?.name ?? branch.name}
                    </h3>
                    <p className="text-sm text-muted mt-1">{localized?.address ?? branch.address}</p>
                  </div>
                  <p className="text-xs font-mono text-muted pt-1">{branch.phone}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="bg-subtle border-t border-line py-12 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo size="md" subtitle={t.footerSub} />
            <p className="text-xs text-muted">{t.footerNote}</p>
          </div>
          <div className="text-[11px] text-muted sm:text-right space-y-1 max-w-lg">
            <p>
              API Docs: <a href="/api/docs" target="_blank" rel="noreferrer" className="underline">/api/docs</a> · Demo access via{' '}
              <Link href="/login" className="underline">/login</Link>
            </p>
            <p>
              Photography: NIH &amp; NavyMedicine (public domain); NYU Medical Center atrium by Joe Shlabotnik (CC BY 2.0 via Flickr).
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
