'use client';

import { ArrowRight } from 'lucide-react';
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
    navQueue: 'Live Queue',
    navBranches: 'Branches',
    navDocs: 'API Docs',
    signIn: 'Sign in',
    workspace: 'Open workspace',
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
    sec1Title: 'Built like a real diagnostic network, not a spreadsheet.',
    sec1Body:
      'Patients visiting Panthapath, Dhanmondi, or Uttara never re-register. Their MRN, consultation slips (NEW or FOLLOW-UP), triage vitals (BP, pulse, weight, temperature), and previous approved lab reports travel with them automatically.',
    sec1Points: [
      'Row-locked booking prevents double serials under simultaneous load.',
      'Auto-detected FOLLOW-UP slip when revisiting the same physician within 30 days.',
      'Emergency schedule delays notify every affected patient in one transaction.',
    ],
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
    footerSub: 'BD Diagnostic Center',
    footerNote: 'BD Diagnostic Center · Fictional patient data for technical assessment.',
  },
  bn: {
    navQueue: 'লাইভ সিরিয়াল',
    navBranches: 'শাখাসমূহ',
    navDocs: 'এপিআই ডক্স',
    signIn: 'লগইন',
    workspace: 'ওয়ার্কস্পেস',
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
    sec1Title: 'স্প্রেডশিট নয়, বাস্তব ডায়াগনস্টিক নেটওয়ার্ক।',
    sec1Body:
      'পান্থপথ, ধানমন্ডি বা উত্তরা — যেকোনো শাখায় একবার নিবন্ধন করলেই রোগীর MRN, ভিজিট স্লিপ (নতুন বা ফলো-আপ), ভাইটালস (BP, পালস, ওজন, তাপমাত্রা) এবং পুরোনো রিপোর্ট স্বয়ংক্রিয়ভাবে পাওয়া যায়।',
    sec1Points: [
      'একসাথে অনেকেই বুক করলেও PostgreSQL লক ডাবল-বুকিং বন্ধ করে।',
      '৩০ দিনের মধ্যে একই ডাক্তারের কাছে গেলে স্লিপ স্বয়ংক্রিয়ভাবে ফলো-আপ হয়।',
      'ডাক্তারের জরুরি পরিবর্তনে প্রভাবিত সব রোগীকে একসাথে অ্যালার্ট পাঠানো হয়।',
    ],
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
    footerSub: 'বিডি ডায়াগনস্টিক সেন্টার',
    footerNote: 'বিডি ডায়াগনস্টিক সেন্টার · কারিগরি মূল্যায়নের জন্য কাল্পনিক রোগীর তথ্য ব্যবহৃত।',
  },
} as const;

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
      {/* Plain editorial header — no floating pills, no blur chrome, no gradients */}
      <header className="sticky top-0 z-30 bg-canvas border-b border-line">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" aria-label="BD Diagnostic Center Home">
            <BrandLogo />
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-7 text-sm">
            <Link href="/queue" className="text-muted hover:text-ink hidden sm:inline whitespace-nowrap">
              {t.navQueue}
            </Link>
            <a href="#branches" className="text-muted hover:text-ink hidden md:inline whitespace-nowrap">
              {t.navBranches}
            </a>
            <a
              href="/api/docs"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink hidden md:inline whitespace-nowrap"
            >
              {t.navDocs}
            </a>
            <button
              type="button"
              onClick={() => setLang((p) => (p === 'en' ? 'bn' : 'en'))}
              className="text-muted hover:text-ink font-medium whitespace-nowrap"
            >
              {isBn ? 'EN' : 'বাংলা'}
            </button>
            <Link
              href={user ? roleHomePath(user.role) : '/login'}
              className="bg-brand text-white px-4 py-2 text-sm font-medium hover:bg-brand-hover transition-colors whitespace-nowrap"
            >
              {user ? t.workspace : t.signIn}
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Split editorial hero with real sunlit architectural photography */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pt-10 pb-14 sm:pt-14 sm:pb-20">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <h1
                className={`text-4xl sm:text-6xl font-semibold text-ink ${
                  isBn
                    ? 'leading-[1.42] sm:leading-[1.38] tracking-normal'
                    : 'leading-[1.08] sm:leading-[1.06] tracking-[-0.03em]'
                }`}
              >
                {t.headline}
              </h1>

              <p
                className={`text-base sm:text-lg text-muted max-w-xl ${
                  isBn ? 'leading-[1.75]' : 'leading-relaxed'
                }`}
              >
                {t.lead}
              </p>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <Link
                  href={user?.role === 'PATIENT' ? '/patient' : '/login'}
                  className="bg-brand text-white px-6 py-3 text-sm font-semibold hover:bg-brand-hover transition-colors whitespace-nowrap"
                >
                  {t.primaryCta}
                </Link>
                <Link
                  href="/queue"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-brand transition-colors whitespace-nowrap"
                >
                  <span>{t.secondaryCta}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="aspect-[16/10] w-full overflow-hidden bg-subtle">
                <img
                  src="/images/mri-diagnostic.jpg"
                  alt="Physician tending to a patient beside a Siemens diagnostic MRI scanner"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Flat tonal quick-action band (Mayo/Cleveland intent navigation, zero boxes) */}
        <section className="bg-subtle">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {t.quick.map(([title, desc, href]) => (
              <Link key={title} href={href} className="group block space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-ink group-hover:text-brand transition-colors">
                    {title}
                  </span>
                  <ArrowRight
                    className="h-4 w-4 text-muted group-hover:text-brand group-hover:translate-x-0.5 transition-all shrink-0"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-sm text-muted leading-snug">{desc}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* Live serial snapshot (clean unboxed horizontal list — no red 500 crash box) */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2
              className={`text-2xl sm:text-3xl font-semibold text-ink ${
                isBn ? 'leading-[1.35]' : 'tracking-tight'
              }`}
            >
              {t.queueTitle}
            </h2>
            <div className="flex items-center gap-5 text-sm">
              <span className="inline-flex items-center gap-2 text-muted">
                <span
                  className={`h-2 w-2 rounded-full ${
                    connected ? 'bg-emerald-700 animate-live-dot' : 'bg-stone-400'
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
            <p className="py-8 border-y border-line text-sm text-muted">{t.queueStandby}</p>
          ) : (
            <div className="overflow-x-auto border-y border-line">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-line text-muted text-xs">
                    <th className="py-3 pr-4 font-medium">Physician</th>
                    <th className="py-3 px-4 font-medium">Branch &amp; Room</th>
                    <th className="py-3 px-4 font-medium text-right">Serving</th>
                    <th className="py-3 px-4 font-medium text-right">Ahead</th>
                    <th className="py-3 pl-4 font-medium text-right">Est. wait</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {doctors.map((doc) => (
                    <tr key={doc.doctorId}>
                      <td className="py-4 pr-4">
                        <Link
                          href={`/doctors/${doc.doctorId}`}
                          className="font-semibold text-ink hover:text-brand underline decoration-line underline-offset-4"
                        >
                          {doc.doctorName}
                        </Link>
                        <p className="text-xs text-muted">{doc.specialty}</p>
                      </td>
                      <td className="py-4 px-4 text-muted">
                        {doc.branchName} · {doc.roomNo}
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-semibold text-brand tabular">
                        {doc.nowServingSerial
                          ? `#${String(doc.nowServingSerial).padStart(2, '0')}`
                          : '—'}
                      </td>
                      <td className="py-4 px-4 text-right tabular text-ink">
                        {doc.waitingCount + doc.bookedCount}
                      </td>
                      <td className="py-4 pl-4 text-right tabular text-muted">
                        ~{doc.estimatedWaitMin} min
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Split editorial feature 1: Real NIH diagnostic imaging photography */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 pb-16 sm:pb-24">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-14 items-center">
            <div className="lg:col-span-6 aspect-[4/3] overflow-hidden bg-subtle">
              <img
                src="/images/hospital-ext.jpg"
                alt="Sunlit modern medical center atrium with glass curtain wall and waiting lounge"
                className="w-full h-full object-cover object-center"
              />
            </div>
            <div className="lg:col-span-6 space-y-5">
              <h2
                className={`text-2xl sm:text-4xl font-semibold text-ink ${
                  isBn ? 'leading-[1.42] sm:leading-[1.38] tracking-normal' : 'leading-[1.15] sm:leading-[1.15] tracking-tight'
                }`}
              >
                {t.sec1Title}
              </h2>
              <p className={`text-base text-muted ${isBn ? 'leading-[1.75]' : 'leading-relaxed'}`}>
                {t.sec1Body}
              </p>
              <ul className="space-y-2.5 text-sm text-ink pt-1">
                {t.sec1Points.map((pt) => (
                  <li key={pt} className="flex gap-3">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-brand shrink-0" aria-hidden="true" />
                    <span className={isBn ? 'leading-[1.65]' : 'leading-relaxed'}>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Split editorial feature 2: Real diagnostic test & stethoscope photography */}
        <section className="bg-surface border-y border-line">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-14 items-center">
              <div className="lg:col-span-6 space-y-5 order-2 lg:order-1">
                <h2
                  className={`text-2xl sm:text-4xl font-semibold text-ink ${
                    isBn ? 'leading-[1.42] sm:leading-[1.38] tracking-normal' : 'leading-[1.15] sm:leading-[1.15] tracking-tight'
                  }`}
                >
                  {t.sec2Title}
                </h2>
                <p className={`text-base text-muted ${isBn ? 'leading-[1.75]' : 'leading-relaxed'}`}>
                  {t.sec2Body}
                </p>
                <ul className="space-y-2.5 text-sm text-ink pt-1">
                  {t.sec2Points.map((pt) => (
                    <li key={pt} className="flex gap-3">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-brand shrink-0" aria-hidden="true" />
                      <span className={isBn ? 'leading-[1.65]' : 'leading-relaxed'}>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:col-span-6 aspect-[4/3] overflow-hidden bg-subtle order-1 lg:order-2">
                <img
                  src="/images/lab-navy.jpg"
                  alt="Clinical laboratory specialist inspecting a pathology sample under a microscope"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Clean horizontal branch directory (no boxed cards) */}
        <section id="branches" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-20 space-y-6">
          <h2
            className={`text-2xl sm:text-3xl font-semibold text-ink ${
              isBn ? 'leading-[1.35]' : 'tracking-tight'
            }`}
          >
            {t.branchesTitle}
          </h2>
          <div className="divide-y divide-line border-y border-line">
            {displayBranches.map((branch) => {
              const localized = isBn ? BN_BRANCH_META[branch.code] : null;
              const docCount = Number(branch.active_doctors ?? 0);
              const openCount = Number(branch.open_slots_today ?? 0);
              return (
                <div
                  key={branch.id}
                  className="py-5 grid sm:grid-cols-12 gap-2 sm:gap-4 items-center text-sm"
                >
                  <div className="sm:col-span-4 font-semibold text-ink">
                    {localized?.name ?? branch.name}
                  </div>
                  <div className="sm:col-span-4 text-muted">
                    {localized?.address ?? branch.address}
                  </div>
                  <div className="sm:col-span-2 text-muted tabular font-mono text-xs">
                    {branch.phone}
                  </div>
                  <div className="sm:col-span-2 sm:text-right text-ink tabular">
                    {isBn
                      ? `${docCount} জন ডাক্তার · ${openCount} খালি`
                      : `${docCount} ${docCount === 1 ? 'doctor' : 'doctors'} · ${openCount} open`}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="bg-subtle border-t border-line py-12 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo subtitle={t.footerSub} />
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
