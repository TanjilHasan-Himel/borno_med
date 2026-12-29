import { AlertTriangle, RefreshCw } from 'lucide-react';
import React from 'react';

interface ConflictBannerProps {
  message: string;
  onReload?: () => void;
  reloadLabel?: string;
}

export function ConflictBanner({
  message,
  onReload,
  reloadLabel = 'Reload latest',
}: ConflictBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-700" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onReload && (
        <button
          type="button"
          onClick={onReload}
          className="inline-flex items-center justify-center gap-1.5 rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-900 hover:bg-rose-100 shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {reloadLabel}
        </button>
      )}
    </div>
  );
}
