const dhakaDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' });

export function todayDhakaIso(): string {
  return dhakaDateFmt.format(new Date());
}

export function addDaysDhakaIso(days: number): string {
  const [y, m, d] = todayDhakaIso().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
