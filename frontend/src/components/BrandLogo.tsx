import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({
  compact = false,
  subtitle = 'BD Diagnostic Center',
  size = 'md',
}: BrandLogoProps) {
  const iconDim = size === 'lg' ? 'h-11 w-11' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  const titleSize =
    size === 'lg' ? 'text-[19px] sm:text-[21px]' : size === 'sm' ? 'text-[16px]' : 'text-[18px]';

  return (
    <span className="inline-flex items-center gap-3 select-none shrink-0 group">
      <svg
        viewBox="0 0 48 48"
        fill="none"
        className={`${iconDim} shrink-0 drop-shadow-sm transition-transform duration-300 group-hover:scale-105`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bdDiagGrad" x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#09463E" />
            <stop offset="100%" stopColor="#148576" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="14" fill="url(#bdDiagGrad)" />
        <path
          d="M21 11h6v10h10v6H27v10h-6V27H11v-6h10V11z"
          fill="#FFFFFF"
          fillOpacity="0.95"
        />
        <path
          d="M8 24h8l2.5-5 4 10 3-6.5 2 1.5H40"
          stroke="#0A4E45"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="leading-none whitespace-nowrap">
          <span
            className={`block ${titleSize} font-normal tracking-normal text-ink font-bn whitespace-nowrap`}
          >
            বিডি ডায়াগনস্টিক
          </span>
          {subtitle && (
            <span className="hidden sm:block text-[11px] font-semibold tracking-wider uppercase text-brand mt-0.5 whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
