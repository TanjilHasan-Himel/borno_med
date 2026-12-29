export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly current?: unknown,
    public readonly existing?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;

  if (!res.ok) {
    throw new ApiError(
      res.status,
      data?.code || 'REQUEST_FAILED',
      data?.error || `Request failed (${res.status})`,
      data?.current,
      data?.existing
    );
  }

  return data as T;
}

export function getSseBaseUrl(): string {
  const direct = process.env.NEXT_PUBLIC_SSE_URL?.replace(/\/$/, '');
  return direct || '';
}
