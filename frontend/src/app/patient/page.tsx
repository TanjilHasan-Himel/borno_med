'use client';

import { AlertTriangle, Bell, CalendarPlus, CheckCircle2, Printer, RefreshCw, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { BarcodeSvg } from '@/components/BarcodeSvg';
import { ConflictBanner } from '@/components/ConflictBanner';
import { EmptyState, SkeletonRows } from '@/components/EmptyState';
import { LabReportModal } from '@/components/LabReportModal';
import { StatusBadge } from '@/components/StatusBadge';
import { VisitSlipModal } from '@/components/VisitSlipModal';
import { ApiError, apiFetch, getSseBaseUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { addDaysIso, formatBdt, formatDateTime, formatTime, todayIso } from '@/lib/format';
import type { Appointment, Branch, Doctor, Invoice, LabOrder, NotificationRow, Patient, Slot } from '@/lib/types';

type TabKey = 'queue' | 'reports' | 'invoices' | 'alerts';

export default function PatientPortalPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('queue');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [reports, setReports] = useState<LabOrder[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);
  const [profile, setProfile] = useState<Patient | null>(null);

  const [branchId, setBranchId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(todayIso());
  const [selectedSlot, setSelectedSlot] = useState('');
  const [reason, setReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [slipAppt, setSlipAppt] = useState<Appointment | null>(null);
  const [openReport, setOpenReport] = useState<LabOrder | null>(null);

  useEffect(() => {
    if (!authLoading && (!user || user.role !== 'PATIENT')) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const loadAll = useCallback(async () => {
    try {
      const [bRes, aRes, rRes, iRes, nRes, pRes] = await Promise.all([
        apiFetch<{ branches: Branch[] }>('/api/branches'),
        apiFetch<{ appointments: Appointment[] }>('/api/appointments'),
        apiFetch<{ labOrders: LabOrder[] }>('/api/lab-orders'),
        apiFetch<{ invoices: Invoice[] }>('/api/invoices'),
        apiFetch<{ notifications: NotificationRow[] }>('/api/notifications'),
        user?.patientId
          ? apiFetch<{ patient: Patient }>(`/api/patients/${user.patientId}/summary`).catch(() => null)
          : Promise.resolve(null),
      ]);
      setBranches(bRes.branches);
      setAppointments(aRes.appointments);
      setReports(rRes.labOrders);
      setInvoices(iRes.invoices);
      setNotifications(nRes.notifications);
      if (pRes?.patient) setProfile(pRes.patient);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load portal data');
    } finally {
      setLoading(false);
    }
  }, [user?.patientId]);

  useEffect(() => {
    if (user?.role === 'PATIENT') {
      void loadAll();
    }
  }, [user, loadAll]);

  useEffect(() => {
    if (!user || user.role !== 'PATIENT') return;
    const qs = branchId ? `?branchId=${branchId}` : '';
    void apiFetch<{ doctors: Doctor[] }>(`/api/doctors${qs}`)
      .then((res) => {
        setDoctors(res.doctors);
        setDoctorId((prev) => (res.doctors.some((d) => d.id === prev) ? prev : (res.doctors[0]?.id ?? '')));
      })
      .catch(() => setDoctors([]));
  }, [branchId, user]);

  const loadSlots = useCallback(async () => {
    if (!doctorId) {
      setSlots([]);
      return;
    }
    try {
      const res = await apiFetch<{ slots: Slot[] }>(
        `/api/slots?doctorId=${doctorId}&date=${date}`
      );
      setSlots(res.slots);
    } catch {
      setSlots([]);
    }
  }, [doctorId, date]);

  useEffect(() => {
    setSelectedSlot('');
  }, [branchId, doctorId, date]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    if (user?.role !== 'PATIENT') return;
    const base = getSseBaseUrl();
    const es = new EventSource(`${base}/api/events/patient`, { withCredentials: true });
    const onLive = (label: string) => {
      setLiveToast(label);
      void loadAll();
      void loadSlots();
    };
    es.addEventListener('appointment', () => onLive('Your appointment queue just updated.'));
    es.addEventListener('schedule_change', () => onLive('Schedule update received from your doctor.'));
    es.addEventListener('lab_update', () => onLive('Your diagnostic sample status just updated live.'));
    es.addEventListener('report_ready', () => onLive('A verified lab report is now ready to view.'));
    return () => es.close();
  }, [user, loadAll, loadSlots]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlot) return;
    setBooking(true);
    setConflictMsg(null);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ appointment: { serial_no: number }; invoice: { invoice_no: string } }>(
        '/api/appointments',
        {
          method: 'POST',
          body: JSON.stringify({ slotId: selectedSlot, reason: reason || undefined }),
        }
      );
      setSuccessMsg(
        `Confirmed! Serial #${res.appointment.serial_no} booked and invoice ${res.invoice.invoice_no} generated.`
      );
      setSelectedSlot('');
      setReason('');
      await Promise.all([loadAll(), loadSlots()]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg(err.message);
        await loadSlots();
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Booking failed');
      }
    } finally {
      setBooking(false);
    }
  };

  if (authLoading || !user || user.role !== 'PATIENT') {
    return (
      <AppShell title="Patient Portal">
        <SkeletonRows count={3} />
      </AppShell>
    );
  }

  const activeAppt = appointments.find((a) =>
    ['BOOKED', 'WAITING', 'DELAYED', 'IN_CONSULT'].includes(a.status)
  );

  return (
    <AppShell
      title="Patient Portal"
      subtitle={`${user.fullName}${user.mrn ? ` · Global MRN ${user.mrn}` : ''}`}
    >
      {liveToast && (
        <div
          role="status"
          className="rounded-lg border border-teal-200 bg-brand-soft px-4 py-2.5 text-sm text-brand flex items-center justify-between gap-2"
        >
          <span className="font-medium">{liveToast}</span>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            className="text-xs underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {conflictMsg && (
        <ConflictBanner
          message={conflictMsg}
          onReload={() => {
            setConflictMsg(null);
            void loadSlots();
          }}
          reloadLabel="Refresh slots"
        />
      )}
      {errorMsg && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {successMsg}
        </div>
      )}

      {/* Global Patient Health Profile Card (QR + Barcode + Vitals across all branches) */}
      {profile && (
        <section className="rounded-lg border border-line bg-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-soft px-3 py-0.5 font-mono text-xs font-semibold text-brand">
                Global MRN · {profile.mrn}
              </span>
              <span className="text-xs text-muted">
                Valid across Panthapath, Dhanmondi &amp; Uttara
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <h2 className="text-lg font-bold text-ink">{profile.full_name}</h2>
              <span className="font-mono text-xs text-muted">{profile.phone}</span>
              <span className="text-xs text-ink">
                {profile.age_years ?? '—'} yrs · {profile.gender ?? '—'} · Blood{' '}
                <strong>{profile.blood_group ?? '—'}</strong>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-muted pt-1">
              <span>Last BP: <strong className="text-ink tabular">{profile.last_bp || '—'}</strong></span>
              <span>Pulse: <strong className="text-ink tabular">{profile.last_pulse_bpm ? `${profile.last_pulse_bpm} bpm` : '—'}</strong></span>
              <span>Weight: <strong className="text-ink tabular">{profile.last_weight_kg ? `${profile.last_weight_kg} kg` : '—'}</strong></span>
              {profile.allergies && (
                <span className="text-rose-800 font-medium">Allergies: {profile.allergies}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4 border-t lg:border-t-0 lg:border-l border-line pt-4 lg:pt-0 lg:pl-5 shrink-0">
            <BarcodeSvg value={profile.mrn} height={32} />
            <div className="bg-white p-1.5 border border-line rounded text-center">
              <QRCodeSVG
                value={`${typeof window !== 'undefined' ? window.location.origin : ''}/patient?mrn=${encodeURIComponent(profile.mrn)}`}
                size={56}
                level="M"
              />
              <p className="text-[9px] font-mono text-muted mt-0.5">PATIENT ID</p>
            </div>
          </div>
        </section>
      )}

      {/* Active Serial Highlight */}
      {activeAppt && (
        <section className="rounded-lg border border-line bg-surface p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                Active Visit
              </span>
              <StatusBadge status={activeAppt.status} />
            </div>
            <h2 className="text-lg font-bold text-ink">
              {activeAppt.doctor_name} · {activeAppt.specialty}
            </h2>
            <p className="text-sm text-muted">
              {activeAppt.branch_name} · {activeAppt.room_no} · {activeAppt.slot_date} at{' '}
              {formatTime(activeAppt.start_time)}
            </p>
            {activeAppt.emergency_message && (
              <p className="text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded px-2.5 py-1 inline-flex items-center gap-1.5 mt-1">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {activeAppt.emergency_message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-4 border-t md:border-t-0 md:border-l border-line pt-4 md:pt-0 md:pl-6 shrink-0">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Your Serial</p>
              <p className="font-mono text-2xl font-bold text-brand tabular">
                #{String(activeAppt.serial_no).padStart(2, '0')}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Now Serving</p>
              <p className="font-mono text-2xl font-bold text-ink tabular">
                {activeAppt.now_serving_serial
                  ? `#${String(activeAppt.now_serving_serial).padStart(2, '0')}`
                  : '--'}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted">Est. Wait</p>
              <p className="font-mono text-2xl font-bold text-ink tabular">
                ~{activeAppt.eta_min}m
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div role="tablist" aria-label="Patient sections" className="flex gap-1 overflow-x-auto">
          {(
            [
              ['queue', 'Book & Visits'],
              ['reports', `Lab Reports (${reports.length})`],
              ['invoices', `Invoices (${invoices.length})`],
              ['alerts', `Alerts (${notifications.length})`],
            ] as Array<[TabKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === key
                  ? 'border-brand text-brand'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            void loadAll();
            void loadSlots();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink pb-2"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {loading ? (
        <SkeletonRows count={4} />
      ) : tab === 'queue' ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={(e) => void handleBook(e)}
            className="lg:col-span-5 rounded-lg border border-line bg-surface p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-brand" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">Book an Appointment</h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="p-branch" className="block text-xs font-medium text-muted mb-1">
                  Branch
                </label>
                  <select
                    id="p-branch"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
                  >
                    <option value="">All Branches (All Specialists)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
              </div>
              <div>
                <label htmlFor="p-date" className="block text-xs font-medium text-muted mb-1">
                  Date
                </label>
                <select
                  id="p-date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
                >
                  <option value={todayIso()}>Today ({todayIso()})</option>
                  <option value={addDaysIso(1)}>Tomorrow ({addDaysIso(1)})</option>
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="p-doctor" className="block text-xs font-medium text-muted">
                  Doctor / Specialist
                </label>
                {doctorId && (
                  <Link
                    href={`/doctors/${doctorId}`}
                    target="_blank"
                    className="text-[11px] font-medium text-brand hover:underline"
                  >
                    View Profile &amp; QR
                  </Link>
                )}
              </div>
              <select
                id="p-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} — {d.specialty} ({d.branch_name} · {formatBdt(d.consultation_fee_bdt)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-xs font-medium text-muted mb-2">Choose time slot</p>
              {slots.length === 0 ? (
                <p className="text-xs text-muted">No slots available for this date.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {slots.map((s) => {
                    const isOpen = s.status === 'OPEN';
                    const active = selectedSlot === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={!isOpen}
                        onClick={() => setSelectedSlot(s.id)}
                        className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-brand bg-brand-soft text-brand'
                            : isOpen
                              ? 'border-line bg-surface hover:border-brand text-ink'
                              : 'border-line bg-subtle text-muted opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <p className="font-mono text-xs font-semibold tabular">
                          {formatTime(s.start_time)}
                        </p>
                        <p className="text-[11px] tabular">
                          #{s.serial_no} · {s.status}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label htmlFor="p-reason" className="block text-xs font-medium text-muted mb-1">
                Visit reason (optional)
              </label>
              <input
                id="p-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Fever follow-up"
                className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedSlot || booking}
              className="w-full rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {booking ? 'Confirming slot...' : 'Confirm Booking'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-ink">Appointment History</h2>
              <Link href="/queue" className="text-xs font-medium text-brand hover:underline">
                Open Live TV Board
              </Link>
            </div>
            {appointments.length === 0 ? (
              <EmptyState
                title="No appointments yet"
                description="Pick an open slot on the left to reserve your serial and generate your invoice automatically."
              />
            ) : (
              <div className="space-y-2.5">
                {appointments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-line bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-brand tabular">
                          #{String(a.serial_no).padStart(2, '0')}
                        </span>
                        <span className="text-sm font-semibold text-ink">{a.doctor_name}</span>
                        <StatusBadge status={a.status} />
                      </div>
                      <p className="text-xs text-muted">
                        {a.branch_name} · {a.room_no} · {a.slot_date} at {formatTime(a.start_time)}
                        {a.delay_minutes > 0 ? ` (+${a.delay_minutes}m delay)` : ''}
                      </p>
                      {a.reason && <p className="text-xs text-ink/80">{a.reason}</p>}
                    </div>
                    <div className="text-left sm:text-right text-xs text-muted shrink-0 space-y-1">
                      {a.invoice_no && (
                        <p className="font-mono text-ink">
                          {a.invoice_no} · {a.invoice_status}
                        </p>
                      )}
                      {['BOOKED', 'WAITING', 'DELAYED'].includes(a.status) && (
                        <p className="tabular">
                          {a.patients_ahead} ahead · ~{a.eta_min}m
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => setSlipAppt(a)}
                        className="inline-flex items-center gap-1 text-brand font-medium hover:underline"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        Print {a.visit_type === 'FOLLOW_UP' ? 'Follow-up' : 'New'} Slip
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : tab === 'reports' ? (
        reports.length === 0 ? (
          <EmptyState
            title="No lab reports found"
            description="Diagnostic reports ordered at any হাসপাতাল টেক branch appear here under your single MRN."
          />
        ) : (
          <div className="space-y-3">
            <div className="flex justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print Approved Reports
              </button>
            </div>
            {reports.map((r) => (
              <div key={r.id} className="rounded-lg border border-line bg-surface p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-muted">
                      {r.order_no} · {r.branch_name}
                    </p>
                    <h3 className="text-base font-semibold text-ink">{r.test_name}</h3>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                {r.status === 'APPROVED' ? (
                  <div className="pt-2 border-t border-line grid sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-muted">Result</p>
                      <p className="font-mono font-semibold text-ink">{r.result_value}</p>
                      <p className="text-xs text-muted mt-0.5">
                        Ref: {r.reference_range || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted">Clinical Summary</p>
                      <p className="text-ink">{r.result_summary || 'Verified normal.'}</p>
                      <p className="text-xs text-muted mt-1">
                        Approved by {r.reviewed_by_name || 'Pathologist'} ·{' '}
                        {formatDateTime(r.approved_at)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setOpenReport(r)}
                        className="mt-2 inline-flex items-center gap-1.5 bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        View / Print / PDF Report
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-2 border-t border-line space-y-2.5">
                    <div className="grid grid-cols-5 gap-1.5 text-[10px]">
                      {(['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'PENDING_REVIEW', 'APPROVED'] as const).map(
                        (step, idx) => {
                          const stepsOrder = ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'PENDING_REVIEW', 'APPROVED'];
                          const currentIdx = stepsOrder.indexOf(r.status);
                          const reached = currentIdx >= idx;
                          return (
                            <div key={step} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full transition-colors ${
                                  reached ? 'bg-brand' : 'bg-subtle'
                                }`}
                              />
                              <p className={reached ? 'font-semibold text-brand' : 'text-muted'}>
                                {step.replace(/_/g, ' ')}
                              </p>
                            </div>
                          );
                        }
                      )}
                    </div>
                    <p className="text-xs text-muted inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-brand shrink-0" aria-hidden="true" />
                      {r.room_label ? `${r.room_label} · ` : ''}
                      {r.sample_code ? `Sample ${r.sample_code} · ` : ''}
                      Live progress updates automatically; draft values remain hidden until pathologist approval.
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : tab === 'invoices' ? (
        invoices.length === 0 ? (
          <EmptyState
            title="No invoices yet"
            description="Invoices are generated automatically when you book an appointment or undergo a diagnostic test."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-sm text-left">
              <thead className="bg-subtle border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Invoice</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3 text-right">Net Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Due</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 font-mono text-xs text-ink whitespace-nowrap">
                      {inv.invoice_no}
                    </td>
                    <td className="px-4 py-3 text-ink">{inv.description}</td>
                    <td className="px-4 py-3 text-muted whitespace-nowrap">{inv.branch_name}</td>
                    <td className="px-4 py-3 font-mono text-right tabular">
                      {formatBdt(inv.net_total_bdt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-right tabular">
                      {formatBdt(inv.net_paid_bdt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-right font-semibold tabular">
                      {formatBdt(inv.due_bdt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No alerts yet"
          description="Schedule delays, serial calls, and approved lab reports will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div key={n.id} className="rounded-lg border border-line bg-surface p-4 flex gap-3">
              <Bell className="h-4 w-4 text-brand shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{n.title}</p>
                  <span className="text-[11px] font-mono text-muted">
                    {n.channel} · {formatDateTime(n.created_at)}
                  </span>
                </div>
                <p className="text-sm text-muted mt-0.5">{n.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {slipAppt && (
        <VisitSlipModal
          appointment={slipAppt}
          labOrders={reports}
          onClose={() => setSlipAppt(null)}
        />
      )}
      {openReport && <LabReportModal report={openReport} onClose={() => setOpenReport(null)} />}
    </AppShell>
  );
}
