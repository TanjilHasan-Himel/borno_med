'use client';

import { AlertTriangle, Volume2, VolumeX } from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useRef, useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { useLiveQueue } from '@/lib/use-live-queue';
import type { Branch } from '@/lib/types';

function playHospitalChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.36);
    });
  } catch {
    // Autoplay may be blocked before user interaction.
  }
}

export default function PublicQueuePage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [chimeOn, setChimeOn] = useState(false);
  const lastSerialsRef = useRef<Map<string, number | null>>(new Map());
  const { doctors, updatedAt, connected } = useLiveQueue(branchId || undefined);

  useEffect(() => {
    void apiFetch<{ branches: Branch[] }>('/api/branches')
      .then((res) => setBranches(res.branches))
      .catch(() => setBranches([]));
  }, []);

  useEffect(() => {
    if (!chimeOn || doctors.length === 0) return;
    let advanced = false;
    for (const doc of doctors) {
      const prev = lastSerialsRef.current.get(doc.doctorId);
      if (prev !== undefined && prev !== doc.nowServingSerial && doc.nowServingSerial !== null) {
        advanced = true;
      }
      lastSerialsRef.current.set(doc.doctorId, doc.nowServingSerial);
    }
    if (advanced) playHospitalChime();
  }, [doctors, chimeOn]);

  const isBn = lang === 'bn';
  const labels = isBn
    ? {
        title: 'লাইভ অপেক্ষা কক্ষ',
        all: 'সব শাখা',
        now: 'এখন চলছে',
        next: 'পরবর্তী',
        waiting: 'অপেক্ষায়',
        booked: 'বুকড',
        done: 'সম্পন্ন',
        est: 'আনুমানিক অপেক্ষা',
        live: 'লাইভ',
        standby: 'অপেক্ষমাণ সংযোগ',
        standbyTitle: 'লাইভ সিরিয়াল ফিড এখন সংযোগের অপেক্ষায় আছে',
        standbyDesc:
          'ক্লিনিক সার্ভার চালু হলেই রুমভিত্তিক সিরিয়াল নম্বর ও অপেক্ষার সময় রিফ্রেশ ছাড়াই এখানে দেখাবে।',
        chime: 'চাইম',
      }
    : {
        title: 'Live Waiting Room',
        all: 'All branches',
        now: 'Now serving',
        next: 'Next',
        waiting: 'Waiting',
        booked: 'Booked',
        done: 'Done',
        est: 'Est. wait',
        live: 'Live',
        standby: 'Standby',
        standbyTitle: 'Waiting for the live clinic queue feed',
        standbyDesc:
          'Once connected to the center server, room serials and rolling wait estimates appear here automatically without refreshing. No patient names or phones are displayed.',
        chime: 'Chime',
      };

  return (
    <div className={`min-h-screen bg-canvas text-ink flex flex-col ${isBn ? 'font-bn' : ''}`}>
      {/* Clean unboxed top bar — replaces the 4 mismatched bordered boxes */}
      <header className="border-b border-line bg-surface">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link href="/" aria-label="BD Diagnostic Center Home">
              <BrandLogo compact />
            </Link>
            <h1 className="text-base sm:text-lg font-semibold text-ink truncate">
              {labels.title}
            </h1>
          </div>

          <div className="flex items-center gap-4 sm:gap-6 text-sm shrink-0">
            <button
              type="button"
              onClick={() => setLang((p) => (p === 'en' ? 'bn' : 'en'))}
              className="text-muted hover:text-ink font-medium whitespace-nowrap"
            >
              {isBn ? 'EN' : 'বাংলা'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !chimeOn;
                setChimeOn(next);
                if (next) playHospitalChime();
              }}
              className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${
                chimeOn ? 'text-brand' : 'text-muted hover:text-ink'
              }`}
              aria-pressed={chimeOn}
            >
              {chimeOn ? (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{labels.chime}</span>
            </button>

            <label htmlFor="branchFilter" className="sr-only">
              Filter by branch
            </label>
            <select
              id="branchFilter"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="bg-transparent border-b border-line focus:border-brand py-1 pr-6 text-sm text-ink outline-none"
            >
              <option value="">{labels.all}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <span className="inline-flex items-center gap-2 text-xs font-medium text-muted whitespace-nowrap">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-700 animate-live-dot' : 'bg-stone-400'
                }`}
                aria-hidden="true"
              />
              {connected ? labels.live : labels.standby}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-5 sm:px-8 py-10">
        {doctors.length === 0 ? (
          <div className="grid lg:grid-cols-12 gap-10 items-center py-8">
            <div className="lg:col-span-6 space-y-3">
              <h2 className="text-2xl sm:text-3xl font-semibold text-ink">
                {labels.standbyTitle}
              </h2>
              <p className="text-base text-muted leading-relaxed max-w-lg">
                {labels.standbyDesc}
              </p>
              <div className="pt-3 flex items-center gap-6 text-sm">
                <Link href="/login" className="font-semibold text-brand hover:underline">
                  Staff / Patient sign in
                </Link>
                <Link href="/" className="text-muted hover:text-ink">
                  Back to overview
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6 aspect-[16/10] overflow-hidden bg-subtle">
              <img
                src="/images/hospital-ext.jpg"
                alt="Sunlit modern medical center atrium"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-8">
            {doctors.map((doc) => (
              <section key={doc.doctorId} className="bg-surface border-t-2 border-brand">
                <div className="px-6 py-5 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-muted">
                      {doc.branchName} · {doc.roomNo}
                    </p>
                    <h2 className="text-xl font-semibold text-ink mt-0.5">{doc.doctorName}</h2>
                    <p className="text-sm text-muted">{doc.specialty}</p>
                  </div>
                  <span className="text-xs text-muted tabular shrink-0">
                    ~{doc.avgConsultMin}m / visit
                  </span>
                </div>

                {doc.emergencyMessage && (
                  <div className="px-6 py-2.5 bg-rose-50 flex items-center gap-2 text-sm text-rose-900 font-medium">
                    <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0" aria-hidden="true" />
                    <span>{doc.emergencyMessage}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 bg-subtle/70">
                  <div className="px-6 py-6 bg-brand-soft">
                    <p className="text-xs font-medium text-brand">{labels.now}</p>
                    <p className="font-mono text-6xl font-bold text-ink tabular mt-1 leading-none">
                      {doc.nowServingSerial
                        ? `#${String(doc.nowServingSerial).padStart(2, '0')}`
                        : '--'}
                    </p>
                  </div>
                  <div className="px-6 py-6">
                    <p className="text-xs font-medium text-muted">{labels.next}</p>
                    <p className="font-mono text-6xl font-bold text-muted tabular mt-1 leading-none">
                      {doc.nextSerial ? `#${String(doc.nextSerial).padStart(2, '0')}` : '--'}
                    </p>
                  </div>
                </div>

                <div className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                  <span className="tabular">
                    {labels.waiting}: <strong className="text-ink">{doc.waitingCount}</strong> ·{' '}
                    {labels.booked}: <strong className="text-ink">{doc.bookedCount}</strong> ·{' '}
                    {labels.done}: <strong className="text-ink">{doc.completedCount}</strong>
                  </span>
                  <span className="font-medium text-ink tabular">
                    {labels.est}: ~{doc.estimatedWaitMin} min
                  </span>
                </div>

                {doc.upcomingSerials.length > 0 && (
                  <div className="px-6 py-3 border-t border-line flex flex-wrap gap-3 items-center text-xs">
                    {doc.upcomingSerials.map((s) => (
                      <span key={s.serialNo} className="inline-flex items-center gap-1.5 tabular">
                        <span className="font-mono font-semibold text-ink">
                          #{String(s.serialNo).padStart(2, '0')}
                        </span>
                        <StatusBadge status={s.status} />
                        <span className="text-muted">~{s.etaMin}m</span>
                      </span>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </main>

      <footer className="border-t border-line px-5 sm:px-8 py-4 flex items-center justify-between text-xs text-muted">
        <span>BD Diagnostic Center · Public display hides all patient names and phone numbers</span>
        <span className="font-mono tabular">
          {updatedAt ? `Synced ${new Date(updatedAt).toLocaleTimeString()}` : 'Standby'}
        </span>
      </footer>
    </div>
  );
}
