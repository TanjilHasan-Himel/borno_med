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

const RESULT_PRESETS: Record<string, Array<{ label: string; value: string; summary: string }>> = {
  CBC: [
    { label: 'Normal (7.4)', value: '7.4', summary: 'WBC, RBC, and platelet counts within normal adult reference interval.' },
    { label: 'Mild Leukocytosis (12.8)', value: '12.8', summary: 'Mildly elevated white blood cell count; correlate clinically.' },
  ],
  HBA1C: [
    { label: 'Normal (5.4%)', value: '5.4%', summary: 'Good glycemic control within normal reference interval (4.0-5.6%).' },
    { label: 'Elevated (7.3%)', value: '7.3%', summary: 'Above target glycemic range; physician follow-up advised.' },
  ],
  LIPID: [
    { label: 'Desirable (178)', value: '178', summary: 'Total cholesterol within desirable range (<200 mg/dL).' },
    { label: 'Borderline High (218)', value: '218', summary: 'Borderline elevated total cholesterol; dietary modification advised.' },
  ],
  TSH: [
    { label: 'Euthyroid (2.1)', value: '2.1', summary: 'Thyroid-stimulating hormone within normal reference interval.' },
    { label: 'Elevated (6.9)', value: '6.9', summary: 'Mildly elevated TSH; repeat with Free T4 recommended.' },
  ],
  ECG: [
    { label: 'Normal Sinus', value: 'Normal sinus rhythm', summary: 'Normal rate and rhythm, no acute ST-T changes.' },
  ],
  XRAY: [
    { label: 'Clear Lung Fields', value: 'Normal lungs & heart', summary: 'Clear bilateral lung fields, normal cardiothoracic ratio, no pleural effusion.' },
  ],
  DENGUE: [
    { label: 'Negative', value: 'Negative', summary: 'Dengue NS1 antigen non-reactive.' },
    { label: 'NS1 Positive', value: 'Positive', summary: 'Dengue NS1 antigen reactive; clinical monitoring advised.' },
  ],
};

export default function LabConsolePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [orders, setOrders] = useState<LabOrder[]>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [selected, setSelected] = useState<LabOrder | null>(null);
  const [checkedBatch, setCheckedBatch] = useState<Record<string, boolean>>({});
  const [draftVersion, setDraftVersion] = useState<number>(1);
  const [sampleCode, setSampleCode] = useState('');
  const [resultValue, setResultValue] = useState('');
  const [resultSummary, setResultSummary] = useState('');
  const [reason, setReason] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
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
    setConflictMsg(null);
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
          setConflictMsg(null);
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
    setCheckedBatch({});
    if (selected) {
      const fresh = res.labOrders.find((o) => o.id === selected.id);
      if (fresh) {
        hydrateOrder(fresh);
      } else {
        const first = res.labOrders[0] ?? null;
        if (first) hydrateOrder(first);
        else setSelected(null);
      }
    }
  };

  const mutateOrder = async (nextStatus?: string) => {
    if (!selected) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setConflictMsg(null);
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
      setSuccessMsg(`Saved ${res.labOrder.order_no} (${res.labOrder.status.replace(/_/g, ' ')}).`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg('This lab record was updated by another colleague. Reload the latest values before saving.');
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
    setConflictMsg(null);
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
      setSuccessMsg(`Report ${res.labOrder.order_no} approved & patient notified.`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflictMsg('This report was updated before approval. Reload and review the latest values.');
      } else {
        setErrorMsg(err instanceof ApiError ? err.message : 'Approval failed');
      }
    } finally {
      setSaving(false);
    }
  };

  const selectedBatchItems = orders
    .filter((o) => o.status === 'PENDING_REVIEW' && checkedBatch[o.id])
    .map((o) => ({ id: o.id, version: o.version }));

  const handleBatchApprove = async () => {
    if (selectedBatchItems.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ approvedCount: number }>('/api/lab-orders/batch-approve', {
        method: 'POST',
        body: JSON.stringify({ items: selectedBatchItems }),
      });
      await reloadSelected();
      setSuccessMsg(`Approved ${res.approvedCount} pending report(s) and notified patients.`);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Batch approval failed');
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
      subtitle="Department sample routing, findings entry, and consultant sign-off"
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

        <div className="flex items-center gap-2">
          {user.role === 'PATHOLOGIST' && selectedBatchItems.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleBatchApprove()}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Approve Selected ({selectedBatchItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void reloadSelected()}
            className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-subtle"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      {conflictMsg && (
        <ConflictBanner
          message={conflictMsg}
          onReload={() => void reloadSelected()}
          reloadLabel="Reload latest"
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
                <div
                  key={o.id}
                  className={`rounded-lg border p-4 transition-colors flex items-start gap-3 ${
                    selected?.id === o.id
                      ? 'border-brand bg-brand-soft/35'
                      : 'border-line bg-surface hover:border-brand/50'
                  }`}
                >
                  {user.role === 'PATHOLOGIST' && o.status === 'PENDING_REVIEW' && (
                    <input
                      type="checkbox"
                      aria-label={`Select ${o.order_no} for batch approval`}
                      checked={Boolean(checkedBatch[o.id])}
                      onChange={(e) =>
                        setCheckedBatch((prev) => ({ ...prev, [o.id]: e.target.checked }))
                      }
                      className="mt-1 h-4 w-4 accent-[#0C4E46]"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => hydrateOrder(o)}
                    className="flex-1 text-left min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs text-muted">{o.order_no}</span>
                      <StatusBadge status={o.status} />
                    </div>
                    <p className="text-sm font-semibold text-ink mt-1">{o.test_name}</p>
                    <p className="text-xs text-muted mt-0.5">
                      {o.patient_name} ({o.patient_mrn}) · {o.room_label || o.department}
                    </p>
                  </button>
                </div>
              ))
            )}
          </div>

          <section className="lg:col-span-7">
            {!selected ? (
              <EmptyState
                title="Select a lab order"
                description="Inspect sample code, enter findings, or approve pending reviews."
              />
            ) : (
              <div className="rounded-lg border border-line bg-surface p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-muted">
                        {selected.order_no}
                      </span>
                      <StatusBadge status={selected.status} />
                    </div>
                    <h2 className="text-lg font-bold text-ink mt-1">{selected.test_name}</h2>
                    <p className="text-xs text-muted">
                      Patient: <strong className="text-ink">{selected.patient_name}</strong> (
                      {selected.patient_mrn}) · {selected.room_label || selected.department} · Ref:{' '}
                      {selected.reference_range || '—'}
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
                      placeholder={
                        selected.reference_range
                          ? `Ref: ${selected.reference_range}`
                          : 'Enter diagnostic finding'
                      }
                      className="w-full rounded-md border border-line px-3 py-2 text-sm font-mono disabled:bg-subtle"
                    />
                    {selected.status !== 'APPROVED' &&
                      (RESULT_PRESETS[selected.test_code] ?? []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {(RESULT_PRESETS[selected.test_code] ?? []).map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => {
                                setResultValue(preset.value);
                                setResultSummary(preset.summary);
                              }}
                              className="rounded-full border border-line bg-subtle px-2.5 py-0.5 text-[11px] font-medium text-ink hover:border-brand hover:text-brand"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      )}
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
                      Revision note (optional)
                    </label>
                    <input
                      id="editReason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Optional clinical note"
                      className="w-full rounded-md border border-line px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {selected.status === 'APPROVED' ? (
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Report verified by {selected.reviewed_by_name || 'Pathologist'} on{' '}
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
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
