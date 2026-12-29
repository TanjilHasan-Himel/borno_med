import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
  subtitle?: string;
}

export function BrandLogo({ compact = false, subtitle = 'Hospital & Diagnostics' }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 select-none shrink-0">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="h-8 w-8 shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#0F6E6E" />
        <path d="M27 14h10v36H27z" fill="#ffffff" opacity="0.22" />
        <path d="M14 27h36v10H14z" fill="#ffffff" opacity="0.22" />
        <path
          d="M12 33h10l4.5-9.5L33 43l5-14 3.5 4H52"
          stroke="#ffffff"
          strokeWidth="3.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="51" cy="15" r="4" fill="#6EE7B7" />
      </svg>
      {!compact && (
        <span className="leading-none whitespace-nowrap">
          <span className="block text-[15px] font-bold tracking-normal text-ink font-bn whitespace-nowrap">
            হাসপাতাল টেক<span className="text-brand">.</span>
          </span>
          {subtitle && (
            <span className="hidden sm:block text-[11px] font-medium text-muted mt-0.5 whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
