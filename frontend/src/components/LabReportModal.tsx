'use client';

import { Printer, X } from 'lucide-react';
import React from 'react';
import { BrandLogo } from './BrandLogo';
import { formatDateTime } from '@/lib/format';
import type { LabOrder } from '@/lib/types';

export function LabReportModal({
  report,
  onClose,
}: {
  report: LabOrder;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Official pathology lab report"
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="print-only-sheet w-full max-w-2xl bg-white text-ink border border-line p-8 space-y-6 max-h-[92vh] overflow-y-auto">
        <div className="no-print flex items-center justify-between">
          <span className="text-xs font-medium text-muted">Official Diagnostic Report (A4 Print Ready)</span>
          <button
            type="button"
            aria-label="Close report"
            onClick={onClose}
            className="p-1 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <header className="border-b-2 border-ink pb-4 flex items-start justify-between gap-4">
          <div>
            <BrandLogo subtitle={`BD Diagnostic Center · ${report.department}`} />
            <p className="text-xs text-muted mt-1.5">
              {report.branch_name}
              {report.branch_address ? ` · ${report.branch_address}` : ''}
              {report.branch_phone ? ` · ${report.branch_phone}` : ''}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-semibold text-ink">{report.order_no}</p>
            <p className="text-muted mt-0.5">Sample: {report.sample_code || '—'}</p>
            <p className="text-emerald-800 font-semibold mt-1">VERIFIED REPORT</p>
          </div>
        </header>

        <dl className="grid sm:grid-cols-4 gap-3 bg-subtle p-4 text-xs">
          <div>
            <dt className="text-muted">Patient Name</dt>
            <dd className="font-semibold text-ink mt-0.5">{report.patient_name}</dd>
          </div>
          <div>
            <dt className="text-muted">Global MRN</dt>
            <dd className="font-mono font-semibold text-ink mt-0.5">{report.patient_mrn}</dd>
          </div>
          <div>
            <dt className="text-muted">Age / Sex</dt>
            <dd className="font-medium text-ink mt-0.5">
              {report.patient_age ?? '—'} yrs · {report.patient_gender ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Reported On</dt>
            <dd className="font-medium text-ink mt-0.5">{formatDateTime(report.approved_at)}</dd>
          </div>
        </dl>

        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-y border-ink text-xs uppercase text-muted">
              <th className="py-2.5 pr-4">Investigation</th>
              <th className="py-2.5 px-4">Result</th>
              <th className="py-2.5 px-4">Unit</th>
              <th className="py-2.5 pl-4">Reference Range</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-line">
              <td className="py-4 pr-4 font-semibold text-ink">{report.test_name}</td>
              <td className="py-4 px-4 font-mono font-bold text-base text-brand">
                {report.result_value}
              </td>
              <td className="py-4 px-4 text-muted">{report.unit || '—'}</td>
              <td className="py-4 pl-4 text-muted">{report.reference_range || '—'}</td>
            </tr>
          </tbody>
        </table>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase text-muted">Clinical Interpretation / Remarks</p>
          <p className="text-sm text-ink leading-relaxed">
            {report.result_summary || 'No abnormal findings noted by reviewing pathologist.'}
          </p>
        </div>

        <footer className="pt-8 border-t border-line flex items-end justify-between gap-4 text-xs">
          <div className="text-muted space-y-0.5">
            <p>Electronically verified — no handwritten correction permitted.</p>
            <p className="font-mono">Record Version v{report.version} · Fictional demo data</p>
          </div>
          <div className="text-right">
            <div className="w-44 border-b border-ink mb-1.5 ml-auto" />
            <p className="font-semibold text-ink">{report.reviewed_by_name || 'Consultant Pathologist'}</p>
            <p className="text-muted">Authorized Reviewer</p>
          </div>
        </footer>

        <div className="no-print flex justify-end gap-2 pt-3 border-t border-line">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-muted hover:text-ink">
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print / Save PDF
          </button>
        </div>
      </div>
    </div>
  );
}
