'use client';

import { Printer, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import React from 'react';
import { BrandLogo } from './BrandLogo';
import { formatTime } from '@/lib/format';
import type { Appointment, LabOrder } from '@/lib/types';

export function VisitSlipModal({
  appointment,
  labOrders = [],
  onClose,
}: {
  appointment: Appointment;
  labOrders?: LabOrder[];
  onClose: () => void;
}) {
  const isFollowUp = appointment.visit_type === 'FOLLOW_UP';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const qrUrl = `${origin}/doctors/${appointment.doctor_id}?mrn=${encodeURIComponent(
    appointment.patient_mrn
  )}`;

  const patientOrders = labOrders.filter((o) => o.patient_id === appointment.patient_id);
  const routingStops = Array.from(
    new Set(patientOrders.map((o) => `${o.test_name} → ${o.room_label || o.department}`))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable visit and Rx slip"
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="print-only-sheet w-full max-w-2xl bg-white text-ink border border-line p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="no-print flex items-center justify-between">
          <span className="text-xs font-medium text-muted">
            A4 Visit, Routing &amp; Clinical Rx Sheet
          </span>
          <button
            type="button"
            aria-label="Close slip"
            onClick={onClose}
            className="p-1 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b-2 border-ink pb-4 flex items-start justify-between gap-4">
          <div>
            <BrandLogo subtitle={`BD Diagnostic Center · ${appointment.branch_name}`} />
            <p className="text-xs text-muted mt-1.5">
              {appointment.branch_address || 'Dhaka, Bangladesh'}
              {appointment.branch_phone ? ` · ${appointment.branch_phone}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-3">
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
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 bg-subtle px-5 py-4">
          <div>
            <p className="text-[11px] text-muted uppercase">Queue Serial</p>
            <p className="text-4xl font-bold text-brand tabular leading-none mt-1">
              #{String(appointment.serial_no).padStart(2, '0')}
            </p>
          </div>
          <div className="text-sm">
            <p className="font-semibold text-ink">{appointment.doctor_name}</p>
            <p className="text-xs text-muted">
              {appointment.specialty} · {appointment.room_no}
            </p>
            <p className="text-xs text-muted tabular">
              {appointment.slot_date} · {formatTime(appointment.start_time)}
            </p>
          </div>
          <div className="bg-white p-1.5 border border-line text-center">
            <QRCodeSVG value={qrUrl} size={68} level="M" />
            <p className="text-[9px] font-mono text-muted mt-0.5">SCAN PORTAL</p>
          </div>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-b border-line pb-4">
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
            <dt className="text-muted">Billing</dt>
            <dd className="font-mono font-medium text-ink mt-0.5">
              {appointment.invoice_no || 'TOKEN'} ({appointment.invoice_status || 'OPEN'})
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-4">
            <dt className="text-muted">Chief Complaint / Reason</dt>
            <dd className="text-ink mt-0.5">{appointment.reason || 'General consultation'}</dd>
          </div>
          {appointment.patient_allergies && (
            <div className="col-span-2 sm:col-span-4">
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
                {appointment.pulse_bpm ? `${appointment.pulse_bpm} bpm` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] text-muted">Weight</p>
              <p className="font-semibold text-ink tabular">
                {appointment.weight_kg ? `${appointment.weight_kg} kg` : '—'}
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

        {/* Clinical Advice / Rx section */}
        <div className="border-t border-line pt-4 space-y-1.5">
          <p className="text-xs font-semibold uppercase text-brand">
            Rx / Clinical Advice
          </p>
          <p className="text-sm text-ink whitespace-pre-line leading-relaxed min-h-[44px]">
            {appointment.rx_advice || 'Follow physician advice during consultation.'}
          </p>
        </div>

        {/* Department Routing Guide */}
        <div className="border-t border-line pt-4 space-y-2">
          <p className="text-xs font-semibold uppercase text-muted">Diagnostic Center Routing</p>
          <ol className="text-xs text-ink space-y-1 list-decimal list-inside">
            <li>Consultation: {appointment.room_no} ({appointment.doctor_name})</li>
            {routingStops.length > 0 ? (
              routingStops.map((stop) => <li key={stop}>{stop}</li>)
            ) : (
              <li className="text-muted">No diagnostic room stops assigned yet.</li>
            )}
          </ol>
        </div>

        <div className="no-print flex justify-end gap-2 pt-3 border-t border-line">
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
            Print A4 Sheet
          </button>
        </div>
      </div>
    </div>
  );
}
