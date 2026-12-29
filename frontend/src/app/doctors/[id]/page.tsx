'use client';

import { ArrowLeft, Building2, CalendarCheck, Clock, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import React, { useEffect, useState } from 'react';
import { BrandLogo } from '@/components/BrandLogo';
import { SkeletonRows } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { formatBdt, formatTime } from '@/lib/format';
import type { Doctor } from '@/lib/types';

interface ProfileSlot {
  id: string;
  slot_date: string;
  start_time: string;
  end_time: string;
  serial_no: number;
  status: string;
}

export default function DoctorPublicProfilePage() {
  const params = useParams<{ id: string }>();
  const doctorId = params?.id;
  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<ProfileSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doctorId) return;
    void apiFetch<{ doctor: Doctor; slots: ProfileSlot[] }>(`/api/doctors/${doctorId}`)
      .then((res) => {
        setDoctor(res.doctor);
        setSlots(res.slots);
      })
      .catch(() => setError('Doctor profile not found'))
      .finally(() => setLoading(false));
  }, [doctorId]);

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/doctors/${doctorId}` : '';
  const openSlots = slots.filter((s) => s.status === 'OPEN');

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-line bg-surface">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" aria-label="BD Diagnostic Center Home">
            <BrandLogo subtitle="BD Diagnostic Center" />
          </Link>
          <div className="flex items-center gap-5 text-sm">
            <Link href="/queue" className="text-muted hover:text-ink">
              Live Queue
            </Link>
            <Link href="/login" className="bg-brand text-white px-4 py-2 font-medium hover:bg-brand-hover">
              Book Appointment
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-5 sm:px-8 py-10 space-y-8">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All centers &amp; doctors
        </Link>

        {loading ? (
          <SkeletonRows count={3} />
        ) : error || !doctor ? (
          <div className="border border-line bg-surface p-8 text-center text-sm text-muted">
            {error || 'Profile unavailable'}
          </div>
        ) : (
          <div className="space-y-8">
            <section className="bg-surface border border-line p-6 sm:p-8 flex flex-col md:flex-row justify-between gap-6">
              <div className="space-y-3 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                  {doctor.specialty}
                </p>
                <h1 className="text-3xl font-bold text-ink tracking-tight">{doctor.full_name}</h1>
                <p className="text-sm font-medium text-ink/80">
                  {doctor.qualifications || 'MBBS, FCPS'}
                </p>
                {doctor.bio && <p className="text-sm text-muted leading-relaxed">{doctor.bio}</p>}

                <div className="pt-2 flex flex-wrap gap-5 text-xs text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-4 w-4 text-brand" aria-hidden="true" />
                    {doctor.branch_name} ({doctor.room_no})
                  </span>
                  {doctor.branch_address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-brand" aria-hidden="true" />
                      {doctor.branch_address}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-brand" aria-hidden="true" />
                    ~{doctor.avg_consult_min} min / visit
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-start md:items-end justify-between gap-4 border-t md:border-t-0 md:border-l border-line pt-5 md:pt-0 md:pl-6 shrink-0">
                <div className="md:text-right">
                  <p className="text-xs text-muted">Consultation Fee</p>
                  <p className="font-mono text-2xl font-bold text-ink tabular">
                    {formatBdt(doctor.consultation_fee_bdt)}
                  </p>
                </div>
                {shareUrl && (
                  <div className="bg-canvas border border-line p-2 text-center">
                    <QRCodeSVG value={shareUrl} size={84} level="M" />
                    <p className="text-[10px] text-muted mt-1">Share Doctor Profile</p>
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-ink">
                  Upcoming Slots ({openSlots.length} open)
                </h2>
                <Link
                  href="/patient"
                  className="inline-flex items-center gap-2 bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                >
                  <CalendarCheck className="h-4 w-4" aria-hidden="true" />
                  Book in Patient Portal
                </Link>
              </div>

              {slots.length === 0 ? (
                <p className="text-sm text-muted">No schedule slots posted for today or tomorrow.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                  {slots.map((s) => (
                    <div
                      key={s.id}
                      className={`border p-3 text-xs ${
                        s.status === 'OPEN'
                          ? 'border-line bg-surface'
                          : 'border-line bg-subtle opacity-65'
                      }`}
                    >
                      <p className="text-[11px] text-muted">{s.slot_date}</p>
                      <p className="font-mono font-semibold text-ink mt-0.5 tabular">
                        {formatTime(s.start_time)}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className="font-mono text-muted">#{s.serial_no}</span>
                        <StatusBadge status={s.status} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
