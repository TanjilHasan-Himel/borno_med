import React from 'react';

const STATUS_MAP: Record<string, string> = {
  OPEN: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  PAID: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  SENT: 'bg-emerald-50 text-emerald-800 border-emerald-200',

  IN_CONSULT: 'bg-brand-soft text-brand border-teal-200',
  PROCESSING: 'bg-brand-soft text-brand border-teal-200',
  SAMPLE_COLLECTED: 'bg-sky-50 text-sky-800 border-sky-200',
  BOOKED: 'bg-sky-50 text-sky-800 border-sky-200',

  WAITING: 'bg-amber-50 text-amber-900 border-amber-200',
  PENDING_REVIEW: 'bg-amber-50 text-amber-900 border-amber-200',
  PARTIAL: 'bg-amber-50 text-amber-900 border-amber-200',
  ORDERED: 'bg-slate-100 text-slate-700 border-slate-200',
  QUEUED: 'bg-amber-50 text-amber-900 border-amber-200',
  UNPAID: 'bg-amber-50 text-amber-900 border-amber-200',

  DELAYED: 'bg-rose-50 text-rose-800 border-rose-200',
  CANCELLED: 'bg-rose-50 text-rose-800 border-rose-200',
  SKIPPED: 'bg-stone-100 text-stone-700 border-stone-200',
  REFUNDED: 'bg-stone-100 text-stone-700 border-stone-200',
  FAILED: 'bg-rose-50 text-rose-800 border-rose-200',
};

export function StatusBadge({ status }: { status: string }) {
  const styles = STATUS_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = status.replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded border text-xs font-medium tracking-wide whitespace-nowrap ${styles}`}
    >
      {label}
    </span>
  );
}
