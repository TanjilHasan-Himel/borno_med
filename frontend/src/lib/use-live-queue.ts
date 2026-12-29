'use client';

import { useEffect, useState } from 'react';
import { apiFetch, getSseBaseUrl } from './api';
import type { PublicDoctorQueue } from './types';

interface LiveQueueState {
  doctors: PublicDoctorQueue[];
  updatedAt: string | null;
  connected: boolean;
  error: string | null;
}

export function useLiveQueue(branchId?: string): LiveQueueState {
  const [state, setState] = useState<LiveQueueState>({
    doctors: [],
    updatedAt: null,
    connected: false,
    error: null,
  });

  useEffect(() => {
    let closed = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    const query = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';

    const loadFallback = async () => {
      try {
        const res = await apiFetch<{ updatedAt: string; doctors: PublicDoctorQueue[] }>(
          `/api/queue/public${query}`
        );
        if (!closed) {
          setState((prev) => ({
            ...prev,
            doctors: res.doctors,
            updatedAt: res.updatedAt,
            error: null,
          }));
        }
      } catch (err) {
        if (!closed) {
          setState((prev) => ({
            ...prev,
            error: err instanceof Error ? err.message : 'Unable to reach live queue',
          }));
        }
      }
    };

    void loadFallback();

    const base = getSseBaseUrl();
    const es = new EventSource(`${base}/api/events/queue${query}`);

    es.addEventListener('queue', (event) => {
      try {
        const payload = JSON.parse((event as MessageEvent).data) as {
          updatedAt: string;
          doctors: PublicDoctorQueue[];
        };
        if (!closed) {
          setState({
            doctors: payload.doctors,
            updatedAt: payload.updatedAt,
            connected: true,
            error: null,
          });
        }
        if (pollTimer) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
      } catch {
        // Ignore malformed SSE frame.
      }
    });

    es.onerror = () => {
      if (closed) return;
      setState((prev) => ({ ...prev, connected: false }));
      // Fall back to gentle polling only while SSE is disconnected.
      if (!pollTimer) {
        pollTimer = setInterval(() => void loadFallback(), 15_000);
      }
    };

    return () => {
      closed = true;
      es.close();
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [branchId]);

  return state;
}
