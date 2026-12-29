export function formatBdt(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-BD')}`;
}

export function formatTime(timeStr: string): string {
  const [hStr, mStr] = (timeStr || '00:00').split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function addDaysIso(days: number): string {
  const now = new Date();
  now.setDate(now.getDate() + days);
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function roleHomePath(role: string): string {
  switch (role) {
    case 'PATIENT':
      return '/patient';
    case 'DOCTOR':
      return '/doctor';
    case 'LAB_TECH':
    case 'PATHOLOGIST':
      return '/lab';
    case 'RECEPTIONIST':
    case 'ADMIN':
      return '/reception';
    default:
      return '/login';
  }
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'LAB_TECH':
      return 'Lab Technician';
    case 'PATHOLOGIST':
      return 'Pathologist';
    case 'RECEPTIONIST':
      return 'Reception';
    case 'ADMIN':
      return 'Admin';
    case 'DOCTOR':
      return 'Doctor';
    case 'PATIENT':
      return 'Patient';
    default:
      return role;
  }
}
