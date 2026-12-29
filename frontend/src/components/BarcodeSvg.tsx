import React from 'react';

// Deterministic Code-39-compatible module encoder (supports A-Z, 0-9, -, ., space)
const CODE39: Record<string, string> = {
  '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn',
  '4': 'nnnwwnnnw', '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw',
  '8': 'wnnwnnwnn', '9': 'nnwwnnwnn', 'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw',
  'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn', 'F': 'nnwnwwnnn',
  'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
  'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww',
  'O': 'wnnnwnnwn', 'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn',
  'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn', 'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw',
  'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn', 'Z': 'nwwnwnnnn',
  '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn',
};

export function buildBarcodeRects(rawValue: string): {
  rects: Array<{ x: number; w: number }>;
  totalWidth: number;
  normalized: string;
} {
  const normalized = rawValue.toUpperCase().replace(/[^A-Z0-9\-. ]/g, '-');
  const full = `*${normalized}*`;
  const rects: Array<{ x: number; w: number }> = [];
  let cursor = 4; // left quiet zone

  for (const ch of full) {
    const pattern = CODE39[ch] || CODE39['-'];
    for (let i = 0; i < pattern.length; i++) {
      const width = pattern[i] === 'w' ? 2.6 : 1;
      if (i % 2 === 0) {
        rects.push({ x: cursor, w: width });
      }
      cursor += width;
    }
    cursor += 1.2; // inter-character narrow gap
  }

  return { rects, totalWidth: cursor + 4, normalized };
}

export function drawVectorBarcodePdf(
  doc: { setFillColor: (r: number, g: number, b: number) => void; rect: (x: number, y: number, w: number, h: number, style?: string) => void },
  value: string,
  x: number,
  y: number,
  targetWidth: number,
  height: number
): string {
  const { rects, totalWidth, normalized } = buildBarcodeRects(value);
  const scale = targetWidth / totalWidth;
  doc.setFillColor(20, 28, 26);
  for (const r of rects) {
    doc.rect(x + r.x * scale, y, r.w * scale, height, 'F');
  }
  return normalized;
}

export function BarcodeSvg({
  value,
  height = 38,
  className = '',
}: {
  value: string;
  height?: number;
  className?: string;
}) {
  const { rects, totalWidth, normalized } = buildBarcodeRects(value);

  return (
    <div className={`inline-flex flex-col items-center ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} ${height}`}
        className="w-full max-w-[230px] h-9 bg-white"
        role="img"
        aria-label={`Tracking barcode ${normalized}`}
      >
        {rects.map((r, idx) => (
          <rect key={idx} x={r.x} y={0} width={r.w} height={height} fill="#141C1A" />
        ))}
      </svg>
      <span className="font-mono text-[10px] tracking-wider text-ink mt-1">{normalized}</span>
    </div>
  );
}
