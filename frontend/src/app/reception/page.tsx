'use client';

import { CheckCircle2, ExternalLink, Mail, MessageSquare, RefreshCw, Search, Send, Stethoscope, UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConflictBanner } from '@/components/ConflictBanner';
import { EmptyState, SkeletonRows } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatBdt, formatDateTime, formatTime, todayIso } from '@/lib/format';
import type {
  AuditLog,
  BranchAnalytics,
  Doctor,
  Invoice,
  NotificationRow,
  Patient,
  PaymentTx,
  Slot,
} from '@/lib/types';

type TabKey = 'patients' | 'doctors' | 'billing' | 'ops' | 'audit' | 'notifications';

export default function ReceptionPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('patients');

  const [queryText, setQueryText] = useState('');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [branches, setBranches] = useState<BranchAnalytics[]>([]);
  const [totals, setTotals] = useState<Record<string, number> | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [notifications, setNotifications] = useState<NotificationRow[]>([]);

  // Register patient form
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAge, setNewAge] = useState('');
  const [newBlood, setNewBlood] = useState('O+');
  const [newAllergies, setNewAllergies] = useState('');
  const [newBp, setNewBp] = useState('');

  // Walk-in booking
  const [walkPatient, setWalkPatient] = useState<Patient | null>(null);
  const [walkDocId, setWalkDocId] = useState('');
  const [walkSlotId, setWalkSlotId] = useState('');

  // Invoice ledger modal
  const [activeInv, setActiveInv] = useState<Invoice | null>(null);
  const [activeTx, setActiveTx] = useState<PaymentTx[]>([]);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'CASH' | 'BKASH' | 'CARD' | 'BANK'>('CASH');
  const [discountAmount, setDiscountAmount] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');

  // Admin doctor onboarding
  const [docName, setDocName] = useState('');
  const [docEmail, setDocEmail] = useState('');
  const [docPassword, setDocPassword] = useState('Demo@1234');
  const [docBranchId, setDocBranchId] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('Medicine');
  const [docQuals, setDocQuals] = useState('MBBS, FCPS');
  const [docRoom, setDocRoom] = useState('Room 204');
  const [docFee, setDocFee] = useState('900');
  const [docBio, setDocBio] = useState('');
  const [createdDocLink, setCreatedDocLink] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && (!user || !['RECEPTIONIST', 'ADMIN'].includes(user.role))) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const loadData = useCallback(async (search = '') => {
    try {
      const [pRes, dRes, iRes, aRes, logRes, nRes] = await Promise.all([
        apiFetch<{ patients: Patient[] }>(
          `/api/patients${search ? `?q=${encodeURIComponent(search)}` : ''}`
        ),
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
        apiFetch<{ invoices: Invoice[] }>('/api/invoices'),
        apiFetch<{ totals: Record<string, number>; branches: BranchAnalytics[] }>(
          '/api/analytics/summary'
        ),
        apiFetch<{ auditLogs: AuditLog[] }>('/api/audit-logs?limit=40'),
        apiFetch<{ notifications: NotificationRow[] }>('/api/notifications?limit=40'),
      ]);
      setPatients(pRes.patients);
      setDoctors(dRes.doctors);
      setWalkDocId((prev) =>
        dRes.doctors.some((d) => d.id === prev) ? prev : (dRes.doctors[0]?.id ?? '')
      );
      setInvoices(iRes.invoices);
      setTotals(aRes.totals);
      setBranches(aRes.branches);
      setDocBranchId((prev) => prev || (aRes.branches[0]?.id ?? ''));
      setAuditLogs(logRes.auditLogs);
      setNotifications(nRes.notifications);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load desk data');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user && ['RECEPTIONIST', 'ADMIN'].includes(user.role)) {
      void loadData();
    }
  }, [user, loadData]);

  const loadWalkSlots = useCallback(async (docId: string) => {
    if (!docId) {
      setSlots([]);
      return;
    }
    try {
      const res = await apiFetch<{ slots: Slot[] }>(
        `/api/slots?doctorId=${docId}&date=${todayIso()}`
      );
      setSlots(res.slots.filter((s) => s.status === 'OPEN'));
    } catch {
      setSlots([]);
    }
  }, []);

  useEffect(() => {
    void loadWalkSlots(walkDocId);
  }, [walkDocId, loadWalkSlots]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ patients: Patient[] }>(
        `/api/patients${queryText ? `?q=${encodeURIComponent(queryText)}` : ''}`
      );
      setPatients(res.patients);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Search failed');
    }
  };

  const handleRegisterPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setConflictMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ patient: Patient }>('/api/patients', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newName,
          phone: newPhone,
          ageYears: newAge ? Number(newAge) : undefined,
          bloodGroup: newBlood,
          allergies: newAllergies || undefined,
          lastBp: newBp || undefined,
        }),
      });
      setSuccessMsg(`Registered ${res.patient.full_name} with global MRN ${res.patient.mrn}.`);
      setNewName('');
      setNewPhone('');
      setNewAge('');
      setNewAllergies('');
      setNewBp('');
      await loadData();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const existing = err.existing as Patient | undefined;
        setConflictMsg(
          existing
            ? `${err.message} Existing: ${existing.full_name} (${existing.mrn}).`
            : err.message
        );
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Registration failed');
      }
    }
  };

  const handleWalkInBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walkPatient || !walkSlotId) return;
    setErrorMsg(null);
    setConflictMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ appointment: { serial_no: number }; invoice: { invoice_no: string } }>(
        '/api/appointments',
        {
          method: 'POST',
          body: JSON.stringify({ slotId: walkSlotId, patientId: walkPatient.id, reason: 'Walk-in visit' }),
        }
      );
      setSuccessMsg(
        `Walk-in booked: ${walkPatient.full_name}, Serial #${res.appointment.serial_no}, Invoice ${res.invoice.invoice_no}.`
      );
      setWalkPatient(null);
      setWalkSlotId('');
      await Promise.all([loadData(), loadWalkSlots(walkDocId)]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg(err.message);
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Walk-in booking failed');
      }
    }
  };

  const openInvoice = async (inv: Invoice) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ invoice: Invoice; transactions: PaymentTx[] }>(
        `/api/invoices/${inv.id}`
      );
      setActiveInv(res.invoice);
      setActiveTx(res.transactions);
      setPayAmount(res.invoice.due_bdt > 0 ? String(res.invoice.due_bdt) : '');
      setDiscountAmount(String(res.invoice.discount_bdt));
      setDiscountReason(res.invoice.discount_reason || '');
      setRefundAmount('');
      setRefundReason('');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load invoice');
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInv) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/api/invoices/${activeInv.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({ amountBdt: Number(payAmount), method: payMethod }),
      });
      await openInvoice(activeInv);
      await loadData();
      setSuccessMsg('Payment recorded in append-only ledger.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Payment failed');
    }
  };

  const handleDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInv) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/api/invoices/${activeInv.id}/discount`, {
        method: 'PATCH',
        body: JSON.stringify({
          discountBdt: Number(discountAmount),
          reason: discountReason,
          expectedVersion: activeInv.version,
        }),
      });
      await openInvoice(activeInv);
      await loadData();
      setSuccessMsg('Discount applied and audited.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Discount failed');
    }
  };

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInv) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/api/invoices/${activeInv.id}/refunds`, {
        method: 'POST',
        body: JSON.stringify({
          amountBdt: Number(refundAmount),
          method: payMethod,
          note: refundReason,
        }),
      });
      await openInvoice(activeInv);
      await loadData();
      setSuccessMsg('Refund recorded in ledger.');
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Refund failed');
    }
  };

  const handleProcessOutbox = async () => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ processed: number }>('/api/notifications/process', {
        method: 'POST',
      });
      setSuccessMsg(`Simulated delivery worker sent ${res.processed} queued notification(s).`);
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Outbox processing failed');
    }
  };

  const handleOnboardDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setCreatedDocLink(null);
    try {
      const res = await apiFetch<{ doctor: Doctor; profilePath: string }>('/api/doctors', {
        method: 'POST',
        body: JSON.stringify({
          fullName: docName,
          email: docEmail,
          password: docPassword,
          branchId: docBranchId,
          specialty: docSpecialty,
          qualifications: docQuals,
          roomNo: docRoom,
          consultationFeeBdt: Number(docFee),
          bio: docBio || undefined,
        }),
      });
      setCreatedDocLink(res.profilePath);
      setSuccessMsg(`Onboarded ${res.doctor.full_name} with initial slots.`);
      setDocName('');
      setDocEmail('');
      setDocBio('');
      await loadData(queryText);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Doctor onboarding failed');
    }
  };

  if (authLoading || !user || !['RECEPTIONIST', 'ADMIN'].includes(user.role)) {
    return (
      <AppShell title="Reception & Operations">
        <SkeletonRows count={3} />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Reception & Operations"
      subtitle="Unified cross-branch patient lookup, append-only billing ledger, KPIs, and audit log"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
        <div role="tablist" className="flex gap-1 overflow-x-auto">
          {(
            [
              ['patients', 'Patients & Walk-In'],
              ['doctors', `Doctors (${doctors.length})`],
              ['billing', `Billing (${invoices.length})`],
              ['ops', 'Branch KPIs'],
              ['audit', 'Audit Log'],
              ['notifications', 'Outbox'],
            ] as Array<[TabKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`px-3.5 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${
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
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-ink pb-2"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh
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
      ) : tab === 'patients' ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 space-y-4">
            <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-muted absolute left-3 top-2.5" aria-hidden="true" />
                <input
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search phone, global MRN, or name across all branches..."
                  aria-label="Search patients"
                  className="w-full rounded-md border border-line bg-surface pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-md bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-hover"
              >
                Lookup
              </button>
            </form>

            {patients.length === 0 ? (
              <EmptyState title="No matching patients" description="Register a new global patient on the right." />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-sm text-left">
                  <thead className="bg-subtle border-b border-line text-xs uppercase text-muted">
                    <tr>
                      <th className="px-4 py-2.5">MRN</th>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Phone</th>
                      <th className="px-4 py-2.5">Home Branch</th>
                      <th className="px-4 py-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {patients.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3 font-mono text-xs text-brand whitespace-nowrap">{p.mrn}</td>
                        <td className="px-4 py-3 font-medium text-ink">{p.full_name}</td>
                        <td className="px-4 py-3 font-mono text-xs text-muted">{p.phone}</td>
                        <td className="px-4 py-3 text-xs text-muted">{p.home_branch_name || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setWalkPatient(p);
                              setWalkSlotId('');
                              void loadWalkSlots(walkDocId);
                            }}
                            className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-brand"
                          >
                            Book Walk-In
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <form
            onSubmit={(e) => void handleRegisterPatient(e)}
            className="lg:col-span-5 rounded-lg border border-line bg-surface p-5 space-y-4 h-fit"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-brand" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink">Register Global Patient</h2>
            </div>
            <p className="text-xs text-muted">
              Duplicate phones across branches are blocked (`409 Conflict`) to preserve one unified
              medical history.
            </p>
            <div>
              <label htmlFor="rName" className="block text-xs font-medium text-ink mb-1">
                Full name
              </label>
              <input
                id="rName"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rPhone" className="block text-xs font-medium text-ink mb-1">
                  Mobile number
                </label>
                <input
                  id="rPhone"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full rounded-md border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="rBlood" className="block text-xs font-medium text-ink mb-1">
                  Blood group
                </label>
                <select
                  id="rBlood"
                  value={newBlood}
                  onChange={(e) => setNewBlood(e.target.value)}
                  className="w-full rounded-md border border-line px-3 py-2 text-sm"
                >
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rAge" className="block text-xs font-medium text-ink mb-1">
                  Age (years)
                </label>
                <input
                  id="rAge"
                  type="number"
                  min={0}
                  max={130}
                  value={newAge}
                  onChange={(e) => setNewAge(e.target.value)}
                  placeholder="32"
                  className="w-full rounded-md border border-line px-3 py-2 text-sm tabular"
                />
              </div>
              <div>
                <label htmlFor="rBp" className="block text-xs font-medium text-ink mb-1">
                  Initial BP
                </label>
                <input
                  id="rBp"
                  value={newBp}
                  onChange={(e) => setNewBp(e.target.value)}
                  placeholder="120/80"
                  className="w-full rounded-md border border-line px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label htmlFor="rAllergies" className="block text-xs font-medium text-ink mb-1">
                Allergies (optional)
              </label>
              <input
                id="rAllergies"
                value={newAllergies}
                onChange={(e) => setNewAllergies(e.target.value)}
                placeholder="e.g. Penicillin / None known"
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
            >
              Create Global MRN
            </button>
          </form>
        </div>
      ) : tab === 'billing' ? (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-sm text-left">
            <thead className="bg-subtle border-b border-line text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Invoice</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3 text-right">Net Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="px-4 py-3 font-mono text-xs">{inv.invoice_no}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-ink">{inv.patient_name}</p>
                    <p className="text-xs font-mono text-muted">{inv.patient_mrn}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted max-w-xs truncate">
                    {inv.description}
                  </td>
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
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void openInvoice(inv)}
                      className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink hover:border-brand"
                    >
                      Ledger
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'doctors' ? (
        <div className="space-y-6">
          {user.role === 'ADMIN' ? (
            <form
              onSubmit={(e) => void handleOnboardDoctor(e)}
              className="rounded-lg border border-line bg-surface p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink inline-flex items-center gap-2">
                    <Stethoscope className="h-4 w-4 text-brand" aria-hidden="true" />
                    Onboard New Doctor / Specialist
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    Creates doctor account, shareable public profile (/doctors/[id]), and initial slots across today &amp; tomorrow.
                  </p>
                </div>
                {createdDocLink && (
                  <Link
                    href={createdDocLink}
                    className="inline-flex items-center gap-1.5 rounded-md border border-brand/30 bg-brand-subtle px-3 py-1.5 text-xs font-medium text-brand hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open Public Profile ({createdDocLink})
                  </Link>
                )}
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="docName" className="block text-xs font-medium text-ink mb-1">Full Name</label>
                  <input
                    id="docName"
                    required
                    value={docName}
                    onChange={(e) => setDocName(e.target.value)}
                    placeholder="Dr. Ashraful Karim"
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="docEmail" className="block text-xs font-medium text-ink mb-1">Login Email</label>
                  <input
                    id="docEmail"
                    type="email"
                    required
                    value={docEmail}
                    onChange={(e) => setDocEmail(e.target.value)}
                    placeholder="neuro@bddiagnostic.demo"
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="docBranch" className="block text-xs font-medium text-ink mb-1">Branch</label>
                  <select
                    id="docBranch"
                    required
                    value={docBranchId}
                    onChange={(e) => setDocBranchId(e.target.value)}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm bg-surface"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="docSpec" className="block text-xs font-medium text-ink mb-1">Specialty</label>
                  <input
                    id="docSpec"
                    list="specialtySuggestions"
                    required
                    value={docSpecialty}
                    onChange={(e) => setDocSpecialty(e.target.value)}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                  <datalist id="specialtySuggestions">
                    <option value="Neurosurgeon" />
                    <option value="Neurology" />
                    <option value="Cardiology" />
                    <option value="Internal Medicine" />
                    <option value="Pediatrics" />
                    <option value="Orthopedics" />
                    <option value="Gynecology" />
                  </datalist>
                </div>
                <div>
                  <label htmlFor="docQuals" className="block text-xs font-medium text-ink mb-1">Qualifications</label>
                  <input
                    id="docQuals"
                    required
                    value={docQuals}
                    onChange={(e) => setDocQuals(e.target.value)}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="docRoom" className="block text-xs font-medium text-ink mb-1">Chamber Room</label>
                  <input
                    id="docRoom"
                    required
                    value={docRoom}
                    onChange={(e) => setDocRoom(e.target.value)}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="docFee" className="block text-xs font-medium text-ink mb-1">Fee (BDT)</label>
                  <input
                    id="docFee"
                    type="number"
                    min={100}
                    required
                    value={docFee}
                    onChange={(e) => setDocFee(e.target.value)}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="docPass" className="block text-xs font-medium text-ink mb-1">Initial Password</label>
                  <input
                    id="docPass"
                    type="text"
                    required
                    minLength={8}
                    value={docPassword}
                    onChange={(e) => setDocPassword(e.target.value)}
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[240px]">
                  <label htmlFor="docBio" className="block text-xs font-medium text-ink mb-1">Clinical Bio (optional)</label>
                  <input
                    id="docBio"
                    value={docBio}
                    onChange={(e) => setDocBio(e.target.value)}
                    placeholder="Senior consultant specializing in neurosurgery and spine care."
                    className="w-full rounded-md border border-line px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Onboard Doctor
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-muted rounded-lg border border-line bg-surface px-4 py-3">
              Specialist directory across all branches. Sign in as <strong>Admin</strong> (`admin@haspataltech.demo`) to onboard new doctors.
            </p>
          )}

          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-sm text-left">
              <thead className="bg-subtle border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Specialty</th>
                  <th className="px-4 py-3">Branch &amp; Room</th>
                  <th className="px-4 py-3 text-right">Fee</th>
                  <th className="px-4 py-3 text-right">Public Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {doctors.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">{d.full_name}</p>
                      {d.qualifications && <p className="text-xs text-muted">{d.qualifications}</p>}
                    </td>
                    <td className="px-4 py-3 text-ink">{d.specialty}</td>
                    <td className="px-4 py-3 text-muted">{d.branch_name} · {d.room_no}</td>
                    <td className="px-4 py-3 font-mono text-right tabular">{formatBdt(d.consultation_fee_bdt)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/doctors/${d.id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-brand hover:border-brand"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        Profile &amp; QR
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'ops' ? (
        <div className="space-y-5">
          {totals && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ['Visits Today', totals.appointmentsToday],
                ['Completed Today', totals.completedToday],
                ['Net Collected', formatBdt(totals.netCollectedBdt)],
                ['Outstanding Due', formatBdt(totals.totalDueBdt)],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-lg border border-line bg-surface p-4">
                  <p className="text-xs text-muted">{label}</p>
                  <p className="font-mono text-2xl font-bold text-ink tabular mt-1">{val}</p>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full text-sm text-left">
              <thead className="bg-subtle border-b border-line text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3 text-right">Visits</th>
                  <th className="px-4 py-3 text-right">Done</th>
                  <th className="px-4 py-3 text-right">Lab Pending</th>
                  <th className="px-4 py-3 text-right">Avg Lab TAT</th>
                  <th className="px-4 py-3 text-right">Collected</th>
                  <th className="px-4 py-3 text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {branches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-4 py-3 font-medium text-ink">
                      {b.name} <span className="font-mono text-xs text-muted">({b.code})</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-right tabular">{b.appointments_today}</td>
                    <td className="px-4 py-3 font-mono text-right tabular">{b.completed_today}</td>
                    <td className="px-4 py-3 font-mono text-right tabular">{b.lab_pending}</td>
                    <td className="px-4 py-3 font-mono text-right tabular">
                      {b.avg_lab_turnaround_min}m
                    </td>
                    <td className="px-4 py-3 font-mono text-right tabular">
                      {formatBdt(b.net_collected_bdt)}
                    </td>
                    <td className="px-4 py-3 font-mono text-right font-semibold tabular">
                      {formatBdt(b.total_due_bdt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'audit' ? (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full text-xs text-left">
            <thead className="bg-subtle border-b border-line uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Region</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="px-4 py-3 font-mono text-muted whitespace-nowrap">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="font-medium text-ink">{log.actor_name || 'System'}</span>{' '}
                    <span className="text-muted">({log.actor_role})</span>
                  </td>
                  <td className="px-4 py-3 font-mono text-ink whitespace-nowrap">{log.action}</td>
                  <td className="px-4 py-3 text-muted whitespace-nowrap">
                    {[log.geo_city, log.geo_country].filter(Boolean).join(', ') || '—'}
                    {log.ip_hash_short && (
                      <span className="block font-mono text-[10px] text-muted/80">
                        #{log.ip_hash_short}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-muted">{log.reason || '—'}</td>
                  <td className="px-4 py-3 font-mono text-muted max-w-md truncate">
                    {log.before_json ? `${JSON.stringify(log.before_json)} → ` : ''}
                    {log.after_json ? JSON.stringify(log.after_json) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-ink">Patient Email &amp; SMS Dispatch Preview</h2>
              <p className="text-xs text-muted mt-0.5">
                Automated notifications triggered when visits complete, lab reports approve, or schedules update.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleProcessOutbox()}
              className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              Dispatch Queued Messages
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {notifications.map((n) => (
              <div key={n.id} className="rounded-lg border border-line bg-surface p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-ink">
                    {n.channel.startsWith('EMAIL') ? (
                      <Mail className="h-4 w-4 text-brand" aria-hidden="true" />
                    ) : (
                      <MessageSquare className="h-4 w-4 text-brand" aria-hidden="true" />
                    )}
                    <span>
                      {n.channel.startsWith('EMAIL')
                        ? 'Email Preview'
                        : n.channel.startsWith('SMS')
                          ? 'SMS Preview'
                          : 'Portal Alert'}
                    </span>
                    <span className="text-muted">·</span>
                    <span className="text-muted">{n.patient_name} ({n.patient_mrn})</span>
                  </div>
                  <StatusBadge status={n.status} />
                </div>
                <div className="rounded-md border border-line bg-subtle p-3 space-y-1">
                  {n.channel.startsWith('EMAIL') && (
                    <p className="text-[11px] text-muted">
                      From: BD Diagnostic Center &lt;reports@bddiagnostic.com&gt;
                    </p>
                  )}
                  <p className="text-sm font-semibold text-ink">{n.title}</p>
                  <p className="text-xs text-muted leading-relaxed">{n.body}</p>
                </div>
                <p className="text-[11px] font-mono text-muted">
                  Queued {formatDateTime(n.created_at)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Walk-In Modal */}
      {walkPatient && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4">
          <form onSubmit={(e) => void handleWalkInBook(e)} className="w-full max-w-md rounded-lg border border-line bg-surface p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink">Walk-In · {walkPatient.full_name}</h2>
              <button type="button" aria-label="Close" onClick={() => setWalkPatient(null)} className="p-1 rounded hover:bg-subtle">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label htmlFor="wDoc" className="block text-xs font-medium text-ink mb-1">Doctor</label>
              <select
                id="wDoc"
                value={walkDocId}
                onChange={(e) => {
                  setWalkDocId(e.target.value);
                  setWalkSlotId('');
                }}
                className="w-full rounded-md border border-line px-3 py-2 text-sm"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} — {d.branch_name} ({formatBdt(d.consultation_fee_bdt)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="wSlot" className="block text-xs font-medium text-ink mb-1">Open slot today</label>
              <select
                id="wSlot"
                required
                value={walkSlotId}
                onChange={(e) => setWalkSlotId(e.target.value)}
                className="w-full rounded-md border border-line px-3 py-2 text-sm font-mono"
              >
                <option value="">Choose a slot...</option>
                {slots.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.serial_no} · {formatTime(s.start_time)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setWalkPatient(null)} className="rounded-md border border-line px-3.5 py-2 text-sm text-muted">
                Cancel
              </button>
              <button type="submit" className="rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-white">
                Confirm Booking
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Invoice Ledger Modal */}
      {activeInv && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-black/35 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg border border-line bg-surface p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-line pb-3">
              <div>
                <p className="font-mono text-xs text-muted">{activeInv.invoice_no}</p>
                <h2 className="text-lg font-bold text-ink">{activeInv.description}</h2>
                <p className="text-xs text-muted">
                  {activeInv.patient_name} ({activeInv.patient_mrn}) · {activeInv.branch_name}
                </p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setActiveInv(null)} className="p-1 rounded hover:bg-subtle">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                ['Subtotal', formatBdt(activeInv.subtotal_bdt)],
                ['Discount', formatBdt(activeInv.discount_bdt)],
                ['Net Paid', formatBdt(activeInv.net_paid_bdt)],
                ['Due Balance', formatBdt(activeInv.due_bdt)],
              ].map(([k, v]) => (
                <div key={String(k)} className="rounded border border-line bg-subtle p-2.5">
                  <p className="text-[11px] text-muted">{k}</p>
                  <p className="font-mono text-sm font-bold text-ink tabular">{v}</p>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-3 gap-4 text-xs">
              <form onSubmit={(e) => void handlePayment(e)} className="rounded border border-line p-3 space-y-2">
                <p className="font-semibold text-ink">Record Payment</p>
                <input
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Amount BDT"
                  className="w-full rounded border border-line px-2 py-1.5 font-mono"
                />
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as 'CASH' | 'BKASH' | 'CARD' | 'BANK')}
                  className="w-full rounded border border-line px-2 py-1.5"
                >
                  {['CASH', 'BKASH', 'CARD', 'BANK'].map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <button type="submit" className="w-full rounded bg-brand py-1.5 text-white font-medium">
                  Add Payment
                </button>
              </form>

              <form onSubmit={(e) => void handleDiscount(e)} className="rounded border border-line p-3 space-y-2">
                <p className="font-semibold text-ink">Apply Discount</p>
                <input
                  type="number"
                  min={0}
                  required
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  placeholder="Discount BDT"
                  className="w-full rounded border border-line px-2 py-1.5 font-mono"
                />
                <input
                  required
                  minLength={4}
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  placeholder="Reason (required)"
                  className="w-full rounded border border-line px-2 py-1.5"
                />
                <button type="submit" className="w-full rounded border border-line bg-subtle py-1.5 text-ink font-medium">
                  Save Discount
                </button>
              </form>

              <form onSubmit={(e) => void handleRefund(e)} className="rounded border border-line p-3 space-y-2">
                <p className="font-semibold text-ink">Issue Refund</p>
                <input
                  type="number"
                  min={1}
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="Refund BDT"
                  className="w-full rounded border border-line px-2 py-1.5 font-mono"
                />
                <input
                  required
                  minLength={4}
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Reason (required)"
                  className="w-full rounded border border-line px-2 py-1.5"
                />
                <button type="submit" className="w-full rounded border border-rose-300 bg-rose-50 py-1.5 text-rose-900 font-medium">
                  Record Refund
                </button>
              </form>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink">Append-Only Ledger Transactions</p>
              {activeTx.length === 0 ? (
                <p className="text-xs text-muted">No payments or refunds recorded yet.</p>
              ) : (
                <div className="divide-y divide-line border border-line rounded-md">
                  {activeTx.map((tx) => (
                    <div key={tx.id} className="px-3 py-2 flex items-center justify-between text-xs">
                      <div>
                        <span className={`font-mono font-semibold ${tx.type === 'REFUND' ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {tx.type}
                        </span>{' '}
                        · {tx.method} · {tx.recorded_by_name}
                        {tx.note && <p className="text-muted">{tx.note}</p>}
                      </div>
                      <span className="font-mono font-semibold tabular">
                        {tx.type === 'REFUND' ? '-' : '+'}
                        {formatBdt(tx.amount_bdt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
