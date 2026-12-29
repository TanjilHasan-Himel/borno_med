'use client';

import { jsPDF } from 'jspdf';
import { Download, Printer, X } from 'lucide-react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarcodeSvg, drawVectorBarcodePdf } from './BarcodeSvg';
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
  const trackingNo = `TRK-${report.order_no}`;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const verifyUrl = `${origin}/patient?report=${encodeURIComponent(report.order_no)}`;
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

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(12, 78, 70);
      doc.text('BD DIAGNOSTIC CENTER', margin, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(78, 89, 85);
      doc.text(
        `${report.branch_name} | ${report.department}${
          report.branch_address ? ` | ${report.branch_address}` : ''
        }`,
        margin,
        y + 5.5
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(6, 95, 70);
      doc.text('VERIFIED LAB REPORT', pageW - margin, y, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(20, 28, 26);
      doc.text(`Order: ${report.order_no} | Sample: ${report.sample_code || '-'}`, pageW - margin, y + 5, {
        align: 'right',
      });

      y += 10;
      doc.setDrawColor(20, 28, 26);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageW - margin, y);
      y += 6;

      // Barcode & QR strip
      doc.setFillColor(246, 248, 247);
      doc.roundedRect(margin, y, innerW, 24, 2, 2, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(78, 89, 85);
      doc.text(`TRACKING NUMBER: ${trackingNo}`, margin + 4, y + 6);
      drawVectorBarcodePdf(doc, trackingNo, margin + 4, y + 8.5, 68, 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(`Reported On: ${formatDateTime(report.approved_at)}`, margin + 80, y + 14);

      const qrDataUrl = qrCanvasRef.current?.toDataURL('image/png');
      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', pageW - margin - 21, y + 2, 18, 18);
      }

      y += 30;

      // Patient info
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'bold');
      doc.text('Patient:', margin, y);
      doc.setFont('helvetica', 'normal');
      doc.text(`${report.patient_name} (${report.patient_mrn})`, margin + 18, y);

      doc.setFont('helvetica', 'bold');
      doc.text('Age / Sex:', margin + 108, y);
      doc.setFont('helvetica', 'normal');
      doc.text(`${report.patient_age ?? '-'} yrs / ${report.patient_gender ?? '-'}`, margin + 128, y);
      y += 9;

      // Results table header
      doc.setDrawColor(20, 28, 26);
      doc.line(margin, y, pageW - margin, y);
      y += 5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(78, 89, 85);
      doc.text('INVESTIGATION', margin, y);
      doc.text('RESULT', margin + 74, y);
      doc.text('UNIT', margin + 112, y);
      doc.text('REFERENCE RANGE', margin + 138, y);
      y += 3;
      doc.line(margin, y, pageW - margin, y);
      y += 7;

      doc.setFontSize(10);
      doc.setTextColor(20, 28, 26);
      doc.setFont('helvetica', 'bold');
      doc.text(report.test_name, margin, y);
      doc.setTextColor(12, 78, 70);
      doc.text(String(report.result_value || '-'), margin + 74, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(78, 89, 85);
      doc.text(report.unit || '-', margin + 112, y);
      doc.text(report.reference_range || '-', margin + 138, y);
      y += 12;

      // Interpretation
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(78, 89, 85);
      doc.text('CLINICAL INTERPRETATION / REMARKS', margin, y);
      y += 5.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(20, 28, 26);
      const summaryLines = doc.splitTextToSize(
        report.result_summary || 'No abnormal findings noted by reviewing pathologist.',
        innerW
      );
      doc.text(summaryLines, margin, y);

      // Signature footer
      doc.setDrawColor(216, 221, 215);
      doc.line(margin, 262, pageW - margin, 262);
      doc.setFontSize(8.5);
      doc.setTextColor(78, 89, 85);
      doc.text(`Electronically verified | Tracking ${trackingNo}`, margin, 270);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(20, 28, 26);
      doc.text(report.reviewed_by_name || 'Consultant Pathologist', pageW - margin, 270, {
        align: 'right',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(78, 89, 85);
      doc.text('Authorized Reviewer', pageW - margin, 275, { align: 'right' });

      doc.save(`Lab-Report-${report.order_no}.pdf`);
    } finally {
      setDownloading(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Official pathology lab report"
      className="print-modal-backdrop fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
    >
      <div className="print-only-sheet w-full max-w-2xl bg-white text-ink border border-line p-8 space-y-6 max-h-[92vh] overflow-y-auto rounded-lg">
        <div className="no-print flex items-center justify-between">
          <span className="text-xs font-medium text-muted">
            Official Diagnostic Report (A4 Print &amp; PDF)
          </span>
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

        <div className="flex flex-wrap items-center justify-between gap-4 bg-subtle p-4 rounded-md">
          <div>
            <p className="text-[11px] text-muted uppercase">Tracking Barcode</p>
            <div className="mt-1">
              <BarcodeSvg value={trackingNo} height={32} />
            </div>
          </div>
          <div className="bg-white p-1.5 border border-line rounded text-center">
            <QRCodeSVG value={verifyUrl} size={60} level="M" />
            <QRCodeCanvas ref={qrCanvasRef} value={verifyUrl} size={140} level="M" className="hidden" />
            <p className="text-[9px] font-mono text-muted mt-0.5">VERIFY</p>
          </div>
        </div>

        <dl className="grid sm:grid-cols-4 gap-3 bg-canvas p-4 text-xs rounded">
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
            <p className="font-mono">Tracking {trackingNo} · Fictional demo data</p>
          </div>
          <div className="text-right">
            <div className="w-44 border-b border-ink mb-1.5 ml-auto" />
            <p className="font-semibold text-ink">{report.reviewed_by_name || 'Consultant Pathologist'}</p>
            <p className="text-muted">Authorized Reviewer</p>
          </div>
        </footer>

        <div className="no-print flex flex-wrap justify-end gap-2 pt-3 border-t border-line">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-muted hover:text-ink">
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
