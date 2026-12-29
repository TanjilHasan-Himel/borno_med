'use client';

import { AlertTriangle, Clock, Languages, RefreshCw, Volume2, VolumeX } from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useRef, useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { useLiveQueue } from '@/lib/use-live-queue';
import type { Branch } from '@/lib/types';

function playHospitalChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    // Browser may block autoplay before user interaction.
  }
}

export default function PublicQueuePage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState<string>('');
  const [lang, setLang] = useState<'en' | 'bn'>('en');
  const [chimeOn, setChimeOn] = useState(false);
  const lastSerialsRef = useRef<Map<string, number | null>>(new Map());
  const { doctors, updatedAt, connected, error } = useLiveQueue(branchId || undefined);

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

  const labels =
    lang === 'bn'
      ? {
          title: 'লাইভ অপেক্ষা কক্ষ বোর্ড',
          sub: 'রিফ্রেশ ছাড়াই তাৎক্ষণিক সিরিয়াল আপডেট (রোগীর নাম বা ফোন দেখানো হয় না)',
          all: 'সব শাখা',
          now: 'এখন চলছে',
          next: 'পরবর্তী সিরিয়াল',
          waiting: 'অপেক্ষায়',
          booked: 'বুকড',
          done: 'সম্পন্ন',
          est: 'আনুমানিক অপেক্ষা',
          upNext: 'এর পরে:',
          live: 'লাইভ SSE',
          reconn: 'সংযোগ চেষ্টা',
          chimeOn: 'চাইম চালু',
          chimeOff: 'চাইম বন্ধ',
        }
      : {
          title: 'Live Waiting Room Board',
          sub: 'Real-time serial display (zero patient PII shown on public screens)',
          all: 'All Branches',
          now: 'Now Serving',
          next: 'Next Serial',
          waiting: 'Waiting',
          booked: 'Booked',
          done: 'Done',
          est: 'Est. new wait',
          upNext: 'Up next:',
          live: 'Live SSE',
          reconn: 'Reconnecting',
          chimeOn: 'Chime on',
          chimeOff: 'Chime off',
        };

  return (
    <div className={`min-h-screen bg-canvas flex flex-col ${lang === 'bn' ? 'font-bn' : ''}`}>
      <header className="border-b border-line bg-surface px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="হাসপাতাল টেক Home">
              <BrandLogo compact />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-ink leading-tight">{labels.title}</h1>
              <p className="text-xs text-muted">{labels.sub}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setLang((p) => (p === 'en' ? 'bn' : 'en'))}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-subtle px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-brand"
            >
              <Languages className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !chimeOn;
                setChimeOn(next);
                if (next) playHospitalChime();
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                chimeOn
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              {chimeOn ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {chimeOn ? labels.chimeOn : labels.chimeOff}
            </button>

            <label htmlFor="branchFilter" className="sr-only">
              Filter by branch
            </label>
            <select
              id="branchFilter"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-md border border-line bg-surface pl-3 pr-8 py-1.5 text-sm text-ink"
            >
              <option value="">{labels.all}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-subtle px-3 py-1 text-xs font-medium text-ink">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? 'bg-emerald-600 animate-live-dot' : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              {connected ? labels.live : labels.reconn}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex items-center gap-2"
          >
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {doctors.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line bg-surface p-12 text-center">
            <p className="text-base font-semibold text-ink">No active doctor queues found</p>
            <p className="text-sm text-muted mt-1">
              Queues appear automatically as soon as the backend API and seed data are running.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-5">
            {doctors.map((doc) => (
              <section
                key={doc.doctorId}
                className="rounded-lg border border-line bg-surface overflow-hidden flex flex-col"
              >
                <div className="px-5 py-4 border-b border-line flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-muted uppercase tracking-wider">
                      {doc.branchName} · {doc.roomNo}
                    </p>
                    <h2 className="text-lg font-bold text-ink mt-0.5">{doc.doctorName}</h2>
                    <p className="text-sm text-muted">{doc.specialty}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded border border-line bg-subtle px-2.5 py-1 text-xs font-medium text-ink tabular shrink-0">
                    <Clock className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    ~{doc.avgConsultMin}m / visit
                  </span>
                </div>

                {doc.emergencyMessage && (
                  <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 flex items-center gap-2 text-sm text-rose-900 font-medium">
                    <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0" aria-hidden="true" />
                    <span>{doc.emergencyMessage}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 divide-x divide-line">
                  <div className="p-5 bg-brand-soft/40">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                      {labels.now}
                    </p>
                    <p className="font-mono text-5xl font-bold text-ink tabular mt-1.5 leading-none">
                      {doc.nowServingSerial
                        ? `#${String(doc.nowServingSerial).padStart(2, '0')}`
                        : '--'}
                    </p>
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                      {labels.next}
                    </p>
                    <p className="font-mono text-5xl font-bold text-muted tabular mt-1.5 leading-none">
                      {doc.nextSerial ? `#${String(doc.nextSerial).padStart(2, '0')}` : '--'}
                    </p>
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-line bg-subtle/50 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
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
                  <div className="px-5 py-3 border-t border-line flex flex-wrap gap-2 items-center">
                    <span className="text-xs text-muted mr-1">{labels.upNext}</span>
                    {doc.upcomingSerials.map((s) => (
                      <span
                        key={s.serialNo}
                        className="inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2 py-1 text-xs font-mono tabular"
                      >
                        #{String(s.serialNo).padStart(2, '0')}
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

      <footer className="border-t border-line bg-surface px-4 sm:px-6 py-3 flex items-center justify-between text-xs text-muted">
        <span className="font-bn">হাসপাতাল টেক · {labels.sub}</span>
        <span className="font-mono tabular">
          {updatedAt ? `Last sync ${new Date(updatedAt).toLocaleTimeString()}` : 'Waiting...'}
        </span>
      </footer>
    </div>
  );
}
