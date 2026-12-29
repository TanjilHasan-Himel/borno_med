'use client';

import { CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ConflictBanner } from '@/components/ConflictBanner';
import { EmptyState, SkeletonRows } from '@/components/EmptyState';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/format';
import type { LabOrder } from '@/lib/types';

const FILTERS = [
  'ALL',
  'ORDERED',
  'SAMPLE_COLLECTED',
  'PROCESSING',
  'PENDING_REVIEW',
  'APPROVED',
] as const;

export default function LabConsolePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [selected, setSelected] = useState<LabOrder | null>(null);
  const [draftVersion, setDraftVersion] = useState<number>(1);
  const [sampleCode, setSampleCode] = useState('');
  const [resultValue, setResultValue] = useState('');
  const [resultSummary, setResultSummary] = useState('');
  const [reason, setReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflictState, setConflictState] = useState<{ message: string; latest?: LabOrder } | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && (!user || !['LAB_TECH', 'PATHOLOGIST', 'ADMIN'].includes(user.role))) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const hydrateOrder = (order: LabOrder) => {
    setSelected(order);
    setDraftVersion(order.version);
    setSampleCode(order.sample_code || '');
    setResultValue(order.result_value || '');
    setResultSummary(order.result_summary || '');
    setReason('');
    setConflictState(null);
  };

  const loadOrders = useCallback(async (activeFilter: string) => {
    try {
      const qs = activeFilter === 'ALL' ? '' : `?status=${activeFilter}`;
      const res = await apiFetch<{ labOrders: LabOrder[] }>(`/api/lab-orders${qs}`);
      setOrders(res.labOrders);
      setSelected((prev) => {
        if (prev && res.labOrders.some((o) => o.id === prev.id)) return prev;
        const first = res.labOrders[0] ?? null;
        if (first) {
          setDraftVersion(first.version);
          setSampleCode(first.sample_code || '');
          setResultValue(first.result_value || '');
          setResultSummary(first.result_summary || '');
          setReason('');
          setConflictState(null);
        }
        return first;
      });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Failed to load lab orders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user && ['LAB_TECH', 'PATHOLOGIST', 'ADMIN'].includes(user.role)) {
      void loadOrders(filter);
    }
  }, [user, filter, loadOrders]);

  const reloadSelected = async () => {
    const qs = filter === 'ALL' ? '' : `?status=${filter}`;
    const res = await apiFetch<{ labOrders: LabOrder[] }>(`/api/lab-orders${qs}`);
    setOrders(res.labOrders);
    if (selected) {
      const fresh = res.labOrders.find((o) => o.id === selected.id);
      if (fresh) hydrateOrder(fresh);
    }
  };

  const mutateOrder = async (nextStatus?: string) => {
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setConflictState(null);
    try {
      const res = await apiFetch<{ labOrder: LabOrder }>(`/api/lab-orders/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          version: draftVersion,
          status: nextStatus,
          sampleCode: sampleCode || undefined,
          resultValue: resultValue || undefined,
          resultSummary: resultSummary || undefined,
          reason: reason || undefined,
        }),
      });
      await reloadSelected();
      setDraftVersion(res.labOrder.version);
      setSuccessMsg(
        `Saved ${res.labOrder.order_no} (now v${res.labOrder.version}, status ${res.labOrder.status}).`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictState({
          message: err.message,
          latest: err.current as LabOrder | undefined,
        });
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Update failed');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setConflictState(null);
    try {
      const res = await apiFetch<{ labOrder: LabOrder }>(
        `/api/lab-orders/${selected.id}/approve`,
        {
          method: 'POST',
          body: JSON.stringify({
            version: draftVersion,
            resultSummary: resultSummary || undefined,
          }),
        }
      );
      await reloadSelected();
      setSuccessMsg(
        `Report ${res.labOrder.order_no} approved & patient notified across all branches.`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictState({
          message: err.message,
          latest: err.current as LabOrder | undefined,
        });
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Approval failed');
      }
    } finally {
      setSaving(false);
    }
  };

  if (authLoading || !user || !['LAB_TECH', 'PATHOLOGIST', 'ADMIN'].includes(user.role)) {
    return (
      <AppShell title="Diagnostic Lab">
        <SkeletonRows count={3} />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Diagnostic Lab Pipeline"
      subtitle="Optimistic version locking blocks concurrent overwrites · Separation of duties enforced"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === f
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              {f.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void reloadSelected()}
          className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Sync latest
        </button>
      </div>

      {conflictState && (
        <div className="space-y-2">
          <ConflictBanner
            message={conflictState.message}
            onReload={() => void reloadSelected()}
            reloadLabel="Load latest version"
          />
          {conflictState.latest && (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 font-mono">
              Server latest: v{conflictState.latest.version} · status={conflictState.latest.status}{' '}
              · result={conflictState.latest.result_value || '—'}
            </div>
          )}
        </div>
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
          <div className="lg:col-span-5 space-y-2.5">
            {orders.length === 0 ? (
              <EmptyState
                title="No lab orders in this stage"
                description="Switch filter tabs to inspect other diagnostic samples."
              />
            ) : (
              orders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => hydrateOrder(o)}
                  className={`w-full text-left rounded-lg border p-4 transition-colors ${
                    selected?.id === o.id
                      ? 'border-brand bg-brand-soft/35'
                      : 'border-line bg-surface hover:border-brand/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-muted">
                      {o.order_no} · v{o.version}
                    </span>
                    <StatusBadge status={o.status} />
                  </div>
                  <p className="text-sm font-semibold text-ink mt-1">{o.test_name}</p>
                  <p className="text-xs text-muted mt-0.5">
                    {o.patient_name} ({o.patient_mrn}) · {o.branch_name}
                  </p>
                </button>
              ))
            )}
          </div>

          <section className="lg:col-span-7">
            {!selected ? (
              <EmptyState
                title="Select a lab order"
                description="Inspect sample barcode, enter findings, or approve pending reviews."
              />
            ) : (
              <div className="rounded-lg border border-line bg-surface p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-muted">
                        {selected.order_no}
                      </span>
                      <span className="font-mono text-xs rounded border border-line bg-subtle px-1.5 py-0.5 text-ink">
                        Editing v{draftVersion}
                      </span>
                      <StatusBadge status={selected.status} />
                    </div>
                    <h2 className="text-lg font-bold text-ink mt-1">{selected.test_name}</h2>
                    <p className="text-xs text-muted">
                      Patient: <strong className="text-ink">{selected.patient_name}</strong> (
                      {selected.patient_mrn}) · Ref: {selected.reference_range || '—'}
                    </p>
                  </div>
                  <p className="text-xs text-muted">
                    Updated {formatDateTime(selected.updated_at)}
                  </p>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="sampleCode" className="block text-xs font-medium text-ink mb-1">
                      Sample code
                    </label>
                    <input
                      id="sampleCode"
                      disabled={selected.status === 'APPROVED'}
                      value={sampleCode}
                      onChange={(e) => setSampleCode(e.target.value)}
                      placeholder="Auto-generated on collect"
                      className="w-full rounded-md border border-line px-3 py-2 text-sm font-mono disabled:bg-subtle"
                    />
                  </div>
                  <div>
                    <label htmlFor="resultValue" className="block text-xs font-medium text-ink mb-1">
                      Result value {selected.unit ? `(${selected.unit})` : ''}
                    </label>
                    <input
                      id="resultValue"
                      disabled={selected.status === 'APPROVED'}
                      value={resultValue}
                      onChange={(e) => setResultValue(e.target.value)}
                      placeholder="e.g. 5.4%"
                      className="w-full rounded-md border border-line px-3 py-2 text-sm font-mono disabled:bg-subtle"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="resultSummary" className="block text-xs font-medium text-ink mb-1">
                    Clinical summary / remarks
                  </label>
                  <textarea
                    id="resultSummary"
                    rows={3}
                    disabled={selected.status === 'APPROVED'}
                    value={resultSummary}
                    onChange={(e) => setResultSummary(e.target.value)}
                    placeholder="Concise diagnostic observation..."
                    className="w-full rounded-md border border-line px-3 py-2 text-sm disabled:bg-subtle"
                  />
                </div>

                {selected.status !== 'APPROVED' && (
                  <div>
                    <label htmlFor="editReason" className="block text-xs font-medium text-muted mb-1">
                      Edit reason (recorded in audit trail)
                    </label>
                    <input
                      id="editReason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Optional note for audit log"
                      className="w-full rounded-md border border-line px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {selected.status === 'APPROVED' ? (
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Locked report approved by {selected.reviewed_by_name || 'Pathologist'} on{' '}
                    {formatDateTime(selected.approved_at)}.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-line">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void mutateOrder()}
                      className="rounded-md border border-line bg-surface px-3.5 py-2 text-sm font-medium text-ink hover:bg-subtle disabled:opacity-50"
                    >
                      Save Draft
                    </button>

                    {selected.status === 'ORDERED' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void mutateOrder('SAMPLE_COLLECTED')}
                        className="rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                      >
                        Mark Sample Collected
                      </button>
                    )}

                    {selected.status === 'SAMPLE_COLLECTED' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void mutateOrder('PROCESSING')}
                        className="rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                      >
                        Start Processing
                      </button>
                    )}

                    {selected.status === 'PROCESSING' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void mutateOrder('PENDING_REVIEW')}
                        className="rounded-md bg-brand px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
                      >
                        Submit for Review
                      </button>
                    )}

                    {selected.status === 'PENDING_REVIEW' && user.role === 'PATHOLOGIST' && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleApprove()}
                        className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                      >
                        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                        Approve &amp; Publish
                      </button>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-muted">
                  Demo tip: open this same order in two browser tabs, save in Tab A, then click
                  Save Draft in Tab B to see optimistic concurrency protection (`409 Conflict`).
                  {selected.last_edited_by_name && (
                    <> Last edited by {selected.last_edited_by_name}.</>
                  )}
                </p>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
