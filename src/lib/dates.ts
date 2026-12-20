// Calendar dates (YYYY-MM-DD) in the reader's own time zone. Reads are logged by day, so these
// never carry a time and never go through UTC, which would shift late-evening logs by a day.

export type IsoDate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function isoFromParts(year: number, month0: number, day: number): IsoDate {
  return `${year}-${pad(month0 + 1)}-${pad(day)}`;
}

export function isoFromDate(date: Date): IsoDate {
  return isoFromParts(date.getFullYear(), date.getMonth(), date.getDate());
}

export function todayIso(now: Date = new Date()): IsoDate {
  return isoFromDate(now);
}

export function addDays(iso: IsoDate, days: number): IsoDate {
  const d = dateFromIso(iso);
  d.setDate(d.getDate() + days);
  return isoFromDate(d);
}

// Local midnight of that day (safe for Intl formatting and day arithmetic).
export function dateFromIso(iso: IsoDate): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function isValidIso(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isoFromDate(dateFromIso(value)) === value;
}

export type Month = { year: number; month0: number };

export function monthOf(iso: IsoDate): Month {
  const d = dateFromIso(iso);
  return { year: d.getFullYear(), month0: d.getMonth() };
}

export function addMonths({ year, month0 }: Month, delta: number): Month {
  const total = year * 12 + month0 + delta;
  return { year: Math.floor(total / 12), month0: ((total % 12) + 12) % 12 };
}

export function compareMonths(a: Month, b: Month): number {
  return a.year * 12 + a.month0 - (b.year * 12 + b.month0);
}

// Weeks of a month for a calendar grid: 7 cells per row, null outside the month.
// weekStart: 0 = Sunday, 1 = Monday.
export function monthGrid({ year, month0 }: Month, weekStart: 0 | 1): (IsoDate | null)[][] {
  const first = new Date(year, month0, 1).getDay();
  const daysInMonth = new Date(year, month0 + 1, 0).getDate();
  const lead = (first - weekStart + 7) % 7;
  const cells: (IsoDate | null)[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(isoFromParts(year, month0, day));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (IsoDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// Sunday-first regions; everyone else starts on Monday. (Intl.Locale#getWeekInfo isn't
// available on every engine we ship to.)
const SUNDAY_FIRST = new Set(['US', 'CA', 'MX', 'BR', 'JP', 'KR', 'TW', 'PH', 'IL', 'SA', 'ZA']);

export function weekStartFor(locale: string): 0 | 1 {
  const region = locale.split(/[-_]/).find((part, i) => i > 0 && /^[A-Z]{2}$/.test(part));
  if (region) return SUNDAY_FIRST.has(region) ? 0 : 1;
  return locale.toLowerCase().startsWith('en') ? 0 : 1;
}
