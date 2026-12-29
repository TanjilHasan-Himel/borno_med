'use client';

import { AlertTriangle, CheckCircle2, FlaskConical, Play, Printer, RefreshCw, SkipForward, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConflictBanner } from '@/components/ConflictBanner';
import { EmptyState, SkeletonRows } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { VisitSlipModal } from '@/components/VisitSlipModal';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatBdt, formatTime, todayIso } from '@/lib/format';
import type { Appointment, Doctor, LabTest } from '@/lib/types';

export default function DoctorConsolePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [tests, setTests] = useState<LabTest[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [shiftMode, setShiftMode] = useState<'DELAY' | 'CANCEL'>('DELAY');
  const [delayMinutes, setDelayMinutes] = useState(30);
  const [shiftReason, setShiftReason] = useState('');

  const [labModalPatient, setLabModalPatient] = useState<{ id: string; name: string } | null>(null);
  const [selectedTestId, setSelectedTestId] = useState('');
  const [slipAppt, setSlipAppt] = useState<Appointment | null>(null);

  useEffect(() => {
    if (!authLoading && (!user || !['DOCTOR', 'ADMIN'].includes(user.role))) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const today = todayIso();
      const docQuery =
        user.role === 'ADMIN' && selectedDoctorId ? `&doctorId=${selectedDoctorId}` : '';
      const [aRes, tRes, dRes] = await Promise.all([
        apiFetch<{ appointments: Appointment[] }>(`/api/appointments?date=${today}${docQuery}`),
        apiFetch<{ tests: LabTest[] }>('/api/lab-tests'),
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
      ]);
      setAppointments(aRes.appointments);
      setTests(tRes.tests);
      setDoctors(dRes.doctors);
      if (!selectedTestId && tRes.tests[0]) setSelectedTestId(tRes.tests[0].id);
      if (user.role === 'DOCTOR' && user.doctorId) {
        setSelectedDoctorId(user.doctorId);
      } else if (!selectedDoctorId && dRes.doctors[0]) {
        setSelectedDoctorId(dRes.doctors[0].id);
      }
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load queue');
    } finally {
      setLoading(false);
    }
  }, [user, selectedDoctorId, selectedTestId]);

  useEffect(() => {
    if (user && ['DOCTOR', 'ADMIN'].includes(user.role)) {
      void loadData();
    }
  }, [user, loadData]);

  const updateStatus = async (appt: Appointment, status: string) => {
    setErrorMsg(null);
    setConflictMsg(null);
    setSuccessMsg(null);
    try {
      await apiFetch(`/api/appointments/${appt.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, expectedVersion: appt.version }),
      });
      setSuccessMsg(`Serial #${appt.serial_no} marked ${status.replace('_', ' ')}. Live board updated.`);
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg(err.message);
        await loadData();
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Update failed');
      }
    }
  };

  const handleEmergencyShift = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDocId = user?.role === 'DOCTOR' ? user.doctorId : selectedDoctorId;
    if (!targetDocId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ affectedCount: number; emergencyMessage: string }>(
        `/api/doctors/${targetDocId}/emergency-shift`,
        {
          method: 'POST',
          body: JSON.stringify({
            mode: shiftMode,
            delayMinutes: shiftMode === 'DELAY' ? delayMinutes : undefined,
            slotDate: todayIso(),
            reason: shiftReason,
          }),
        }
      );
      setSuccessMsg(
        `Schedule updated (${res.emergencyMessage}). Queued alerts for ${res.affectedCount} affected patient(s).`
      );
      setEmergencyOpen(false);
      setShiftReason('');
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to shift schedule');
    }
  };

  const activeDoc = doctors.find((d) => d.id === selectedDoctorId);

  const handleOrderLab = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!labModalPatient || !selectedTestId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ order: { order_no: string }; invoice: { invoice_no: string } }>(
        '/api/lab-orders',
        {
          method: 'POST',
          body: JSON.stringify({
            patientId: labModalPatient.id,
            testId: selectedTestId,
            ...(activeDoc?.branch_id ? { branchId: activeDoc.branch_id } : {}),
          }),
        }
      );
      setSuccessMsg(
        `Lab order ${res.order.order_no} created with invoice ${res.invoice.invoice_no}.`
      );
      setLabModalPatient(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to order test');
    }
  };

  if (authLoading || !user || !['DOCTOR', 'ADMIN'].includes(user.role)) {
    return (
      <AppShell title="Doctor Console">
        <SkeletonRows count={3} />
        {slipAppt && <VisitSlipModal appointment={slipAppt} onClose={() => setSlipAppt(null)} />}
    </AppShell>
    );
  }

  const inConsult = appointments.find((a) => a.status === 'IN_CONSULT');
  const queueList = appointments.filter((a) =>
    ['WAITING', 'BOOKED', 'DELAYED', 'SKIPPED'].includes(a.status)
  );
  const completedList = appointments.filter((a) => a.status === 'COMPLETED');

  return (
    <AppShell
      title="Doctor Queue Console"
      subtitle={activeDoc ? `${activeDoc.full_name} · ${activeDoc.branch_name} · ${activeDoc.room_no}` : 'Manage live patient serials'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {user.role === 'ADMIN' && (
            <select
              aria-label="Select doctor"
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} ({d.branch_name})
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>

        <button
          type="button"
          onClick={() => setEmergencyOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md border border-rose-300 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-900 hover:bg-rose-100"
        >
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          Emergency Delay / Cancel
        </button>
      </div>

      {conflictMsg && (
        <ConflictBanner message={conflictMsg} onReload={() => setConflictMsg(null)} reloadLabel="Dismiss" />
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

      {loading ? (
        <SkeletonRows count={4} />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Active Patient Card */}
          <section className="lg:col-span-5 rounded-lg border border-line bg-surface p-5 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-brand">
                In Consultation
              </span>
              {inConsult && <StatusBadge status={inConsult.status} />}
            </div>

            {inConsult ? (
              <div className="space-y-4">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-4xl font-bold text-ink tabular">
                    #{String(inConsult.serial_no).padStart(2, '0')}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-ink truncate">{inConsult.patient_name}</h2>
                    <p className="text-xs font-mono text-muted">
                      {inConsult.patient_mrn} · {inConsult.visit_type === 'FOLLOW_UP' ? 'FOLLOW-UP' : 'NEW'} ·{' '}
                      {inConsult.patient_age ?? '—'}y {inConsult.patient_blood_group ?? ''}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 bg-subtle p-2.5 text-center text-xs">
                  <div><p className="text-[10px] text-muted">BP</p><p className="font-semibold tabular">{inConsult.bp_reading || '—'}</p></div>
                  <div><p className="text-[10px] text-muted">Pulse</p><p className="font-semibold tabular">{inConsult.pulse_bpm || '—'}</p></div>
                  <div><p className="text-[10px] text-muted">Weight</p><p className="font-semibold tabular">{inConsult.weight_kg ? `${inConsult.weight_kg}kg` : '—'}</p></div>
                  <div><p className="text-[10px] text-muted">Temp</p><p className="font-semibold tabular">{inConsult.temp_f ? `${inConsult.temp_f}°F` : '—'}</p></div>
                </div>
                {inConsult.patient_allergies && (
                  <p className="text-xs text-rose-800">Allergies: <strong>{inConsult.patient_allergies}</strong></p>
                )}
                <p className="text-sm text-muted">
                  Reason: <span className="text-ink">{inConsult.reason || 'General consultation'}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setSlipAppt(inConsult)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  Print Visit Slip
                </button>

                <div className="grid sm:grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => void updateStatus(inConsult, 'COMPLETED')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-brand px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-brand-hover"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Complete Visit
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateStatus(inConsult, 'SKIPPED')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-subtle"
                  >
                    <SkipForward className="h-4 w-4" aria-hidden="true" />
                    Skip
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setLabModalPatient({
                      id: inConsult.patient_id,
                      name: inConsult.patient_name,
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-teal-200 bg-brand-soft px-3.5 py-2 text-sm font-medium text-brand hover:bg-teal-100"
                >
                  <FlaskConical className="h-4 w-4" aria-hidden="true" />
                  Order Diagnostic Test
                </button>
              </div>
            ) : (
              <EmptyState
                title="No patient inside room"
                description="Call the next waiting or booked serial from the queue to update the public TV board live."
              />
            )}
          </section>

          {/* Upcoming Queue */}
          <section className="lg:col-span-7 space-y-4">
            <h2 className="text-base font-semibold text-ink">
              Today&apos;s Queue ({queueList.length} pending · {completedList.length} completed)
            </h2>

            {queueList.length === 0 ? (
              <EmptyState
                title="Queue is clear"
                description="No pending patients left for today."
              />
            ) : (
              <div className="space-y-2.5">
                {queueList.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg border border-line bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-base font-bold text-ink tabular">
                          #{String(a.serial_no).padStart(2, '0')}
                        </span>
                        <span className="text-sm font-semibold text-ink">{a.patient_name}</span>
                        <span className="font-mono text-xs text-muted">{a.patient_mrn}</span>
                        <StatusBadge status={a.status} />
                      </div>
                      <p className="text-xs text-muted">
                        Slot {formatTime(a.start_time)}
                        {a.delay_minutes > 0 ? ` (+${a.delay_minutes}m delay)` : ''} ·{' '}
                        {a.reason || 'Consultation'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void updateStatus(a, 'IN_CONSULT')}
                        className="inline-flex items-center gap-1 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Call In
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setLabModalPatient({ id: a.patient_id, name: a.patient_name })
                        }
                        className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
                      >
                        Lab Test
                      </button>
                      {a.status !== 'SKIPPED' && (
                        <button
                          type="button"
                          onClick={() => void updateStatus(a, 'SKIPPED')}
                          className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-muted hover:text-ink"
                        >
                          Skip
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Emergency Shift Modal */}
      {emergencyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Emergency schedule change"
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleEmergencyShift(e)}
            className="w-full max-w-md rounded-lg border border-line bg-surface p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">Emergency Schedule Change</h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setEmergencyOpen(false)}
                className="p-1 rounded hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-muted">
              Runs in one database transaction: shifts/cancels remaining slots today, writes audit
              log, broadcasts SSE banner to the waiting room TV, and queues SMS/in-app alerts for
              every affected patient.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['DELAY', 'CANCEL'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setShiftMode(m)}
                  className={`rounded-md border px-3 py-2 text-sm font-medium ${
                    shiftMode === m
                      ? 'border-rose-300 bg-rose-50 text-rose-900'
                      : 'border-line text-muted'
                  }`}
                >
                  {m === 'DELAY' ? 'Delay Schedule' : 'Mark Unavailable'}
                </button>
              ))}
            </div>
            {shiftMode === 'DELAY' && (
              <div>
                <label htmlFor="delayMin" className="block text-xs font-medium text-ink mb-1">
                  Delay duration (minutes)
                </label>
                <select
                  id="delayMin"
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(Number(e.target.value))}
                  className="w-full rounded-md border border-line px-3 py-2 text-sm"
                >
                  {[15, 30, 45, 60, 90, 120].map((min) => (
                    <option key={min} value={min}>
                      +{min} minutes
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="shiftReason" className="block text-xs font-medium text-ink mb-1">
                Reason (shown on live board &amp; alerts)
              </label>
              <textarea
                id="shiftReason"
                required
                minLength={5}
                rows={3}
                value={shiftReason}
                onChange={(e) => setShiftReason(e.target.value)}
                placeholder="e.g. Emergency ward round at nearby hospital"
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmergencyOpen(false)}
                className="rounded-md border border-line px-3.5 py-2 text-sm text-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-rose-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-rose-800"
              >
                Apply &amp; Notify Patients
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Lab Test Modal */}
      {labModalPatient && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Order diagnostic test"
          className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4"
        >
          <form
            onSubmit={(e) => void handleOrderLab(e)}
            className="w-full max-w-md rounded-lg border border-line bg-surface p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">
                Order Lab Test · {labModalPatient.name}
              </h2>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setLabModalPatient(null)}
                className="p-1 rounded hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label htmlFor="labTestSelect" className="block text-xs font-medium text-ink mb-1">
                Select test (auto-creates invoice)
              </label>
              <select
                id="labTestSelect"
                value={selectedTestId}
                onChange={(e) => setSelectedTestId(e.target.value)}
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              >
                {tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.code}) — {formatBdt(t.price_bdt)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLabModalPatient(null)}
                className="rounded-md border border-line px-3.5 py-2 text-sm text-muted"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
              >
                Create Order &amp; Invoice
              </button>
            </div>
          </form>
        </div>
      )}
      {slipAppt && <VisitSlipModal appointment={slipAppt} onClose={() => setSlipAppt(null)} />}
    </AppShell>
  );
}
