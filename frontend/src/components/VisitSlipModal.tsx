'use client';

import { Printer, X } from 'lucide-react';
import React from 'react';
import { BrandLogo } from './BrandLogo';
import { formatTime } from '@/lib/format';
import type { Appointment } from '@/lib/types';

function PseudoBarcode({ seed }: { seed: string }) {
  const bars = seed.split('').flatMap((ch, idx) => {
    const code = ch.charCodeAt(0) + idx * 7;
    return [1 + (code % 3), 1 + ((code >> 1) % 2), 1 + ((code >> 2) % 3)];
  });
  return (
    <div className="flex items-stretch justify-center gap-[2px] h-10" aria-hidden="true">
      {bars.slice(0, 32).map((w, i) => (
        <span
          key={i}
          className={i % 2 === 0 ? 'bg-ink' : 'bg-transparent'}
          style={{ width: `${w}px` }}
        />
      ))}
    </div>
  );
}

export function VisitSlipModal({
  appointment,
  onClose,
}: {
  appointment: Appointment;
  onClose: () => void;
}) {
  const isFollowUp = appointment.visit_type === 'FOLLOW_UP';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable visit slip"
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="print-only-sheet w-full max-w-md bg-white text-ink border border-line p-6 space-y-5">
        <div className="no-print flex items-center justify-between">
          <span className="text-xs font-medium text-muted">Patient Visit Token</span>
          <button
            type="button"
            aria-label="Close slip"
            onClick={onClose}
            className="p-1 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b-2 border-ink pb-4 flex items-start justify-between gap-3">
          <div>
            <BrandLogo subtitle={appointment.branch_name} />
            <p className="text-[11px] text-muted mt-1.5">
              {appointment.branch_address || 'Dhaka, Bangladesh'}
              {appointment.branch_phone ? ` · ${appointment.branch_phone}` : ''}
            </p>
          </div>
          <span
            className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider border ${
              isFollowUp
                ? 'border-brand text-brand bg-brand-soft'
                : 'border-ink text-ink bg-subtle'
            }`}
          >
            {isFollowUp ? 'FOLLOW-UP' : 'NEW PATIENT'}
          </span>
        </div>

        <div className="flex items-end justify-between bg-subtle px-4 py-3.5">
          <div>
            <p className="text-[11px] text-muted uppercase">Queue Serial</p>
            <p className="text-4xl font-bold text-brand tabular leading-none mt-1">
              #{String(appointment.serial_no).padStart(2, '0')}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-ink">{appointment.room_no}</p>
            <p className="text-xs text-muted tabular">
              {appointment.slot_date} · {formatTime(appointment.start_time)}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs border-b border-line pb-4">
          <div>
            <dt className="text-muted">Patient Name</dt>
            <dd className="font-semibold text-ink mt-0.5">{appointment.patient_name}</dd>
          </div>
          <div>
            <dt className="text-muted">Global MRN</dt>
            <dd className="font-mono font-semibold text-ink mt-0.5">{appointment.patient_mrn}</dd>
          </div>
          <div>
            <dt className="text-muted">Age / Sex / Blood</dt>
            <dd className="font-medium text-ink mt-0.5">
              {appointment.patient_age ?? '—'} yrs · {appointment.patient_gender ?? '—'} ·{' '}
              {appointment.patient_blood_group ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Physician</dt>
            <dd className="font-semibold text-ink mt-0.5">{appointment.doctor_name}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-muted">Chief Complaint / Reason</dt>
            <dd className="text-ink mt-0.5">{appointment.reason || 'General consultation'}</dd>
          </div>
          {appointment.patient_allergies && (
            <div className="col-span-2">
              <dt className="text-muted">Known Allergies</dt>
              <dd className="text-rose-800 font-medium mt-0.5">{appointment.patient_allergies}</dd>
            </div>
          )}
        </dl>

        <div>
          <p className="text-[11px] font-semibold text-muted uppercase mb-2">Triage Vitals</p>
          <div className="grid grid-cols-4 gap-2 text-center bg-canvas p-2.5 text-xs">
            <div>
              <p className="text-[10px] text-muted">BP</p>
              <p className="font-semibold text-ink tabular">{appointment.bp_reading || '—'}</p>
            </div>
            <div>
              <p className="text-[10px] text-muted">Pulse</p>
              <p className="font-semibold text-ink tabular">
                {appointment.pulse_bpm ? `${appointment.pulse_bpm}` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-muted">Weight</p>
              <p className="font-semibold text-ink tabular">
                {appointment.weight_kg ? `${appointment.weight_kg}kg` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-muted">Temp</p>
              <p className="font-semibold text-ink tabular">
                {appointment.temp_f ? `${appointment.temp_f}°F` : '—'}
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 space-y-2 text-center">
          <PseudoBarcode seed={`${appointment.patient_mrn}-${appointment.serial_no}`} />
          <p className="font-mono text-[11px] text-muted">
            {appointment.patient_mrn} · {appointment.invoice_no || 'TOKEN'} ({appointment.invoice_status || 'OPEN'})
          </p>
          <p className="text-[10px] text-muted">
            Track live serial on /queue · Present this slip at room entrance
          </p>
        </div>

        <div className="no-print flex justify-end gap-2 pt-2 border-t border-line">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-muted hover:text-ink"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print Slip
          </button>
        </div>
      </div>
    </div>
  );
}
