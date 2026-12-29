'use client';

import { CheckCircle2, ExternalLink, ShieldCheck, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QRCodeSVG } from 'qrcode.react';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { BarcodeSvg } from '@/components/BarcodeSvg';
import { SkeletonRows } from '@/components/EmptyState';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime, roleLabel } from '@/lib/format';
import type { AuditLog, Branch, Patient, UserRole } from '@/lib/types';

interface StaffRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  branch_id: string | null;
  branch_name: string | null;
  doctor_id: string | null;
  active: boolean;
  audit_count: number;
}

const ROLE_SCOPE: Record<UserRole, { allowed: string[]; blocked: string[] }> = {
  PATIENT: {
    allowed: ['Own appointments, vitals & Rx PDFs', 'Own approved lab reports & invoices', 'Public /queue & doctor profiles'],
    blocked: ['Other patients’ records (403 IDOR)', 'Draft unapproved lab values (hidden)', 'Staff, audit & admin routes (403)'],
  },
  DOCTOR: {
    allowed: ['Manage chamber queue & call serials', 'Write Rx notes & order multi-test labs', 'Shareable doctor profile & QR'],
    blocked: ['Billing invoices & refunds (403)', 'Approving lab results (403)', 'Admin staff onboarding & KPIs (403)'],
  },
  LAB_TECH: {
    allowed: ['Collect samples & enter lab findings', 'Submit orders for pathologist review'],
    blocked: ['Approving lab reports (403)', 'Billing invoices & refunds (403)', 'Admin staff & KPI routes (403)'],
  },
  PATHOLOGIST: {
    allowed: ['Review & approve PENDING_REVIEW orders', 'Batch sign-off (separation of duties)'],
    blocked: ['Self-approving own edits (403)', 'Billing invoices & refunds (403)', 'Admin staff onboarding (403)'],
  },
  RECEPTIONIST: {
    allowed: ['Cross-branch patient lookup & walk-ins', 'Branch billing ledger, discounts & refunds', 'Branch-scoped outbox & audit log'],
    blocked: ['Other branches’ records (403)', 'Onboarding doctors or staff (403)', 'Approving lab reports (403)'],
  },
  ADMIN: {
    allowed: ['All-branch KPIs & full immutable audit log', 'Onboard doctors & branch staff accounts', 'Global patient/staff oversight'],
    blocked: ['Self-approving lab results (Pathologist only)', 'Mutating audit or payment ledger (DB trigger)'],
  },
};

export default function ProfilePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [patient, setPatient] = useState<Patient | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Admin staff onboarding form
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPass, setSPass] = useState('Demo@1234');
  const [sRole, setSRole] = useState<'RECEPTIONIST' | 'LAB_TECH' | 'PATHOLOGIST' | 'ADMIN'>('RECEPTIONIST');
  const [sBranchId, setSBranchId] = useState('');

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    try {
      const [auditRes, brRes, pRes, sRes] = await Promise.all([
        apiFetch<{ auditLogs: AuditLog[] }>('/api/audit-logs/me'),
        apiFetch<{ branches: Branch[] }>('/api/branches'),
        user.patientId
          ? apiFetch<{ patient: Patient }>(`/api/patients/${user.patientId}/summary`).catch(() => null)
          : Promise.resolve(null),
        user.role === 'ADMIN'
          ? apiFetch<{ staff: StaffRow[] }>('/api/staff').catch(() => null)
          : Promise.resolve(null),
      ]);
      setAuditLogs(auditRes.auditLogs);
      setBranches(brRes.branches);
      setSBranchId((prev) => prev || brRes.branches[0]?.id || '');
      if (pRes?.patient) setPatient(pRes.patient);
      if (sRes?.staff) setStaff(sRes.staff);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) void loadProfile();
  }, [user, loadProfile]);

  const handleOnboardStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiFetch('/api/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: sName,
          email: sEmail,
          password: sPass,
          role: sRole,
          branchId: sRole === 'ADMIN' ? null : sBranchId,
        }),
      });
      setSuccessMsg(`Created ${sRole} account for ${sName}.`);
      setSName('');
      setSEmail('');
      await loadProfile();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to onboard staff');
    }
  };

  if (authLoading || !user) {
    return (
      <AppShell title="My Profile & Audit">
        <SkeletonRows count={3} />
      </AppShell>
    );
  }

  const scope = ROLE_SCOPE[user.role];
  const branchName =
    user.role === 'ADMIN'
      ? 'All Branches (Global)'
      : branches.find((b) => b.id === user.branchId)?.name || 'Cross-Branch Global';

  return (
    <AppShell
      title="My Profile, ID & Audit"
      subtitle="Role-isolated identity card, server-enforced RBAC scope, and personal audit trail"
    >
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
        <SkeletonRows count={3} />
      ) : (
        <div className="space-y-6">
          {/* Identity Card */}
          <section className="rounded-lg border border-line bg-surface p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-brand-soft px-3 py-0.5 text-xs font-semibold text-brand">
                  {roleLabel(user.role)}
                </span>
                <span className="text-xs text-muted">{branchName}</span>
              </div>
              <h2 className="text-xl font-bold text-ink">{user.fullName}</h2>
              <p className="text-sm text-muted">{user.email}</p>
              <dl className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-xs">
                <div>
                  <dt className="text-muted">Account ID</dt>
                  <dd className="font-mono font-medium text-ink">{user.id}</dd>
                </div>
                {patient && (
                  <div>
                    <dt className="text-muted">Global MRN</dt>
                    <dd className="font-mono font-semibold text-brand">{patient.mrn}</dd>
                  </div>
                )}
                {user.doctorId && (
                  <div>
                    <dt className="text-muted">Doctor Profile</dt>
                    <dd>
                      <Link
                        href={`/doctors/${user.doctorId}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 font-medium text-brand hover:underline"
                      >
                        Public Profile &amp; QR
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {patient && (
              <div className="flex items-center gap-4 border-t lg:border-t-0 lg:border-l border-line pt-4 lg:pt-0 lg:pl-5 shrink-0">
                <BarcodeSvg value={patient.mrn} height={32} />
                <div className="bg-white p-1.5 border border-line rounded text-center">
                  <QRCodeSVG
                    value={`${typeof window !== 'undefined' ? window.location.origin : ''}/patient?mrn=${encodeURIComponent(patient.mrn)}`}
                    size={56}
                    level="M"
                  />
                  <p className="text-[9px] font-mono text-muted mt-0.5">PATIENT ID</p>
                </div>
              </div>
            )}
          </section>

          {/* RBAC Scope */}
          <section className="grid md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-line bg-surface p-5 space-y-2">
              <h3 className="text-sm font-semibold text-ink inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                Allowed for {roleLabel(user.role)}
              </h3>
              <ul className="space-y-1.5 text-xs text-ink list-disc list-inside">
                {scope.allowed.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-line bg-surface p-5 space-y-2">
              <h3 className="text-sm font-semibold text-ink">Blocked / Isolated by Server RBAC</h3>
              <ul className="space-y-1.5 text-xs text-muted list-disc list-inside">
                {scope.blocked.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Admin Staff Directory & Onboarding */}
          {user.role === 'ADMIN' && (
            <section className="space-y-4">
              <form
                onSubmit={(e) => void handleOnboardStaff(e)}
                className="rounded-lg border border-line bg-surface p-5 space-y-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-ink">Onboard Branch Staff</h3>
                  <p className="text-xs text-muted mt-0.5">
                    Creates Receptionist, Lab Tech, Pathologist, or Admin login with branch isolation.
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <input
                    required
                    value={sName}
                    onChange={(e) => setSName(e.target.value)}
                    placeholder="Full name"
                    className="rounded-md border border-line px-3 py-2 text-sm"
                  />
                  <input
                    required
                    type="email"
                    value={sEmail}
                    onChange={(e) => setSEmail(e.target.value)}
                    placeholder="staff@bddiagnostic.demo"
                    className="rounded-md border border-line px-3 py-2 text-sm"
                  />
                  <select
                    value={sRole}
                    onChange={(e) => setSRole(e.target.value as typeof sRole)}
                    className="rounded-md border border-line px-3 py-2 text-sm bg-surface"
                  >
                    <option value="RECEPTIONIST">Receptionist</option>
                    <option value="LAB_TECH">Lab Tech</option>
                    <option value="PATHOLOGIST">Pathologist</option>
                    <option value="ADMIN">Admin</option>
                  </select>
                  <select
                    disabled={sRole === 'ADMIN'}
                    value={sBranchId}
                    onChange={(e) => setSBranchId(e.target.value)}
                    className="rounded-md border border-line px-3 py-2 text-sm bg-surface disabled:bg-subtle"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Add Staff
                  </button>
                </div>
              </form>

              <div className="overflow-x-auto rounded-lg border border-line bg-surface">
                <table className="w-full text-xs text-left">
                  <thead className="bg-subtle border-b border-line uppercase text-muted">
                    <tr>
                      <th className="px-4 py-3">Staff / Doctor</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Branch Scope</th>
                      <th className="px-4 py-3">User ID</th>
                      <th className="px-4 py-3 text-right">Audit Events</th>
                      <th className="px-4 py-3 text-right">Link</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {staff.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink">{m.full_name}</p>
                          <p className="text-muted">{m.email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-ink">{m.role}</td>
                        <td className="px-4 py-3 text-muted">{m.branch_name || 'All Branches'}</td>
                        <td className="px-4 py-3 font-mono text-muted">{m.id.slice(0, 8)}…</td>
                        <td className="px-4 py-3 font-mono text-right tabular">{m.audit_count}</td>
                        <td className="px-4 py-3 text-right">
                          {m.doctor_id ? (
                            <Link
                              href={`/doctors/${m.doctor_id}`}
                              target="_blank"
                              className="text-brand font-medium hover:underline"
                            >
                              Profile &amp; QR
                            </Link>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Actor-Isolated Personal Audit Activity */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-ink">
              My Audit Activity ({auditLogs.length})
            </h3>
            <div className="overflow-x-auto rounded-lg border border-line bg-surface">
              <table className="w-full text-xs text-left">
                <thead className="bg-subtle border-b border-line uppercase text-muted">
                  <tr>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Region</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-5 text-center text-muted">
                        No audit events recorded for this account yet.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="px-4 py-3 font-mono text-muted whitespace-nowrap">
                          {formatDateTime(log.created_at)}
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-ink">{log.action}</td>
                        <td className="px-4 py-3 text-muted">{log.entity_type}</td>
                        <td className="px-4 py-3 text-muted">{log.branch_name || 'Global'}</td>
                        <td className="px-4 py-3 text-muted">
                          {[log.geo_city, log.geo_country].filter(Boolean).join(', ') || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
