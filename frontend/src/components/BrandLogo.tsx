import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
}

export function BrandLogo({ compact = false, subtitle }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none shrink-0">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className="h-6 w-6 shrink-0"
        aria-hidden="true"
      >
        <path d="M16 4h8v12h12v8H24v12h-8V24H4v-8h12V4z" fill="#0C4E46" />
        <rect x="17" y="17" width="6" height="6" fill="#F8F8F5" />
      </svg>
      {!compact && (
        <span className="leading-none whitespace-nowrap">
          <span className="block text-[16px] font-bold tracking-normal text-ink font-bn whitespace-nowrap">
            বিডি ডায়াগনস্টিক
          </span>
          {subtitle && (
            <span className="hidden sm:block text-[11px] font-normal text-muted mt-0.5 whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
