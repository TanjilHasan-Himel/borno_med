'use client';

import { jsPDF } from 'jspdf';
import { Download, Printer, X } from 'lucide-react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarcodeSvg, drawVectorBarcodePdf } from './BarcodeSvg';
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
  const trackingNo = `TRK-${appointment.patient_mrn.replace(/^CB-/, '')}-S${String(
    appointment.serial_no
  ).padStart(2, '0')}`;
  const qrUrl = `${origin}/doctors/${appointment.doctor_id}?mrn=${encodeURIComponent(
    appointment.patient_mrn
  )}&trk=${encodeURIComponent(trackingNo)}`;

  const patientOrders = labOrders.filter((o) => o.patient_id === appointment.patient_id);
  const routingStops = Array.from(
    new Set(patientOrders.map((o) => `${o.test_name} -> ${o.room_label || o.department}`))
  );

  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleDownloadPdf = () => {
    setDownloading(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const pageW = 210;
      const margin = 14;
      const innerW = pageW - margin * 2;
      let y = 16;

      // Header band
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(12, 78, 70);
      doc.text('BD DIAGNOSTIC CENTER', margin, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(78, 89, 85);
      doc.text(
        `${appointment.branch_name} | ${appointment.branch_address || 'Dhaka, Bangladesh'}${
          appointment.branch_phone ? ` | ${appointment.branch_phone}` : ''
        }`,
        margin,
        y + 5.5
      );

      // Visit badge on top-right
      doc.setFillColor(isFollowUp ? 230 : 238, isFollowUp ? 239 : 240, isFollowUp ? 236 : 234);
      doc.roundedRect(pageW - margin - 34, y - 5, 34, 8, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(12, 78, 70);
      doc.text(isFollowUp ? 'FOLLOW-UP' : 'NEW PATIENT', pageW - margin - 17, y + 0.5, {
        align: 'center',
      });

      y += 10;
      doc.setDrawColor(20, 28, 26);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageW - margin, y);
      y += 7;

      // Serial, Doctor, Tracking Barcode & QR box
      doc.setFillColor(246, 248, 247);
      doc.roundedRect(margin, y, innerW, 34, 2, 2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(78, 89, 85);
      doc.text('QUEUE SERIAL', margin + 4, y + 6);

      doc.setFontSize(22);
      doc.setTextColor(12, 78, 70);
      doc.text(`#${String(appointment.serial_no).padStart(2, '0')}`, margin + 4, y + 16);

      doc.setFontSize(8);
      doc.setTextColor(78, 89, 85);
      doc.text(`TRACKING: ${trackingNo}`, margin + 4, y + 23);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(20, 28, 26);
      doc.text(appointment.doctor_name, margin + 48, y + 8);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(78, 89, 85);
      doc.text(`${appointment.specialty} | ${appointment.room_no}`, margin + 48, y + 13.5);
      doc.text(
        `${appointment.slot_date} | ${formatTime(appointment.start_time)}`,
        margin + 48,
        y + 18.5
      );

      // Draw crisp 1D vector barcode
      drawVectorBarcodePdf(doc, trackingNo, margin + 48, y + 21.5, 62, 8.5);

      // Embed QR Code canvas
      const qrDataUrl = qrCanvasRef.current?.toDataURL('image/png');
      if (qrDataUrl) {
        doc.setFillColor(255, 255, 255);
        doc.rect(pageW - margin - 29, y + 2.5, 26, 29, 'F');
        doc.addImage(qrDataUrl, 'PNG', pageW - margin - 27.5, y + 3.5, 23, 23);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(78, 89, 85);
        doc.text('SCAN PORTAL', pageW - margin - 16, y + 30, { align: 'center' });
      }

      y += 42;

      // Patient details grid
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(78, 89, 85);
      doc.text('PATIENT & VISIT DETAILS', margin, y);
      y += 5;

      const rows: Array<[string, string, string, string]> = [
        [
          'Patient Name:',
          appointment.patient_name,
          'Global MRN:',
          appointment.patient_mrn,
        ],
        [
          'Age / Sex / Blood:',
          `${appointment.patient_age ?? '-'} yrs | ${appointment.patient_gender ?? '-'} | ${
            appointment.patient_blood_group ?? '-'
          }`,
          'Billing:',
          `${appointment.invoice_no || 'TOKEN'} (${appointment.invoice_status || 'OPEN'})`,
        ],
      ];

      doc.setFontSize(9.5);
      for (const [l1, v1, l2, v2] of rows) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(78, 89, 85);
        doc.text(l1, margin, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(20, 28, 26);
        doc.text(v1, margin + 32, y);

        doc.setFont('helvetica', 'bold');
        doc.setTextColor(78, 89, 85);
        doc.text(l2, margin + 96, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(20, 28, 26);
        doc.text(v2, margin + 120, y);
        y += 6;
      }

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(78, 89, 85);
      doc.text('Chief Complaint:', margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(20, 28, 26);
      const complaintLines = doc.splitTextToSize(
        appointment.reason || 'General consultation',
        innerW - 32
      );
      doc.text(complaintLines, margin + 32, y);
      y += Math.max(6, complaintLines.length * 4.8);

      if (appointment.patient_allergies) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(159, 18, 57);
        doc.text(`Known Allergies: ${appointment.patient_allergies}`, margin, y);
        y += 6;
      }

      y += 2;
      // Vitals strip
      doc.setFillColor(248, 248, 245);
      doc.roundedRect(margin, y, innerW, 14, 1.5, 1.5, 'F');
      const vitals: Array<[string, string]> = [
        ['BP', appointment.bp_reading || '-'],
        ['Pulse', appointment.pulse_bpm ? `${appointment.pulse_bpm} bpm` : '-'],
        ['Weight', appointment.weight_kg ? `${appointment.weight_kg} kg` : '-'],
        ['Temp', appointment.temp_f ? `${appointment.temp_f} F` : '-'],
      ];
      vitals.forEach(([lbl, val], idx) => {
        const vx = margin + idx * (innerW / 4) + innerW / 8;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(78, 89, 85);
        doc.text(lbl, vx, y + 5, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(20, 28, 26);
        doc.text(val, vx, y + 10.5, { align: 'center' });
      });
      y += 20;

      // Rx / Clinical Advice section
      doc.setDrawColor(216, 221, 215);
      doc.line(margin, y, pageW - margin, y);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(12, 78, 70);
      doc.text('Rx / CLINICAL ADVICE', margin, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(20, 28, 26);
      const rxText =
        appointment.rx_advice?.trim() || 'Follow physician clinical advice during consultation.';
      const rxLines = doc.splitTextToSize(rxText, innerW);
      doc.text(rxLines, margin, y);
      y += Math.max(22, rxLines.length * 5.2 + 8);

      // Department Routing Guide
      doc.line(margin, y, pageW - margin, y);
      y += 6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(78, 89, 85);
      doc.text('DIAGNOSTIC CENTER ROUTING', margin, y);
      y += 5.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(20, 28, 26);
      const stops = [
        `1. Consultation: ${appointment.room_no} (${appointment.doctor_name})`,
        ...(routingStops.length > 0
          ? routingStops.map((s, i) => `${i + 2}. ${s}`)
          : ['2. No diagnostic room stops assigned yet.']),
      ];
      for (const stop of stops) {
        const stopLines = doc.splitTextToSize(stop, innerW);
        doc.text(stopLines, margin, y);
        y += stopLines.length * 5;
      }

      // Footer
      doc.setDrawColor(216, 221, 215);
      doc.line(margin, 274, pageW - margin, 274);
      doc.setFontSize(8);
      doc.setTextColor(78, 89, 85);
      doc.text(
        `BD Diagnostic Center · Tracking ${trackingNo} · Digitally generated visit & Rx slip`,
        margin,
        280
      );

      doc.save(`Visit-Rx-${appointment.patient_mrn}-S${appointment.serial_no}.pdf`);
    } finally {
      setDownloading(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable visit and Rx slip"
      className="print-modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="print-only-sheet w-full max-w-2xl bg-white text-ink border border-line p-6 sm:p-8 space-y-5 max-h-[92vh] overflow-y-auto rounded-lg">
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
          <div className="flex flex-col items-end gap-1.5">
            <span
              className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider border ${
                isFollowUp
                  ? 'border-brand text-brand bg-brand-soft'
                  : 'border-ink text-ink bg-subtle'
              }`}
            >
              {isFollowUp ? 'FOLLOW-UP' : 'NEW PATIENT'}
            </span>
            <span className="font-mono text-[11px] text-muted">{trackingNo}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 bg-subtle px-5 py-4 rounded-md">
          <div>
            <p className="text-[11px] text-muted uppercase">Queue Serial</p>
            <p className="text-4xl font-bold text-brand tabular leading-none mt-1">
              #{String(appointment.serial_no).padStart(2, '0')}
            </p>
          </div>
          <div className="text-sm flex-1 min-w-[180px]">
            <p className="font-semibold text-ink">{appointment.doctor_name}</p>
            <p className="text-xs text-muted">
              {appointment.specialty} · {appointment.room_no}
            </p>
            <p className="text-xs text-muted tabular mb-2">
              {appointment.slot_date} · {formatTime(appointment.start_time)}
            </p>
            <BarcodeSvg value={trackingNo} height={32} />
          </div>
          <div className="bg-white p-1.5 border border-line text-center rounded">
            <QRCodeSVG value={qrUrl} size={68} level="M" />
            <QRCodeCanvas ref={qrCanvasRef} value={qrUrl} size={140} level="M" className="hidden" />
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
          <div className="grid grid-cols-4 gap-2 text-center bg-canvas p-2.5 text-xs rounded">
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
          <p className="text-xs font-semibold uppercase text-brand">Rx / Clinical Advice</p>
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

        <div className="no-print flex flex-wrap justify-end gap-2 pt-3 border-t border-line">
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
            className="inline-flex items-center gap-2 rounded-md border border-line bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-subtle"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print A4 Sheet
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {downloading ? 'Generating...' : 'Download PDF'}
          </button>
        </div>
      </div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(modalContent, document.body);
}
