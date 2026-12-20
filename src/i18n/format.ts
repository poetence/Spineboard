// Locale-aware formatting. Never build dates or numbers by hand in UI code.
import i18n from './index';

export function formatDate(
  value: Date | string,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' },
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat(i18n.language, options).format(date);
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(i18n.language, options).format(value);
}

// MARC/ISO 639-2 bibliographic codes (Open Library uses them) that differ from the
// terminology codes Intl understands.
const BIBLIOGRAPHIC_TO_TERMINOLOGY: Record<string, string> = {
  alb: 'sqi',
  arm: 'hye',
  baq: 'eus',
  bur: 'mya',
  chi: 'zho',
  cze: 'ces',
  dut: 'nld',
  fre: 'fra',
  geo: 'kat',
  ger: 'deu',
  gre: 'ell',
  ice: 'isl',
  mac: 'mkd',
  mao: 'mri',
  may: 'msa',
  per: 'fas',
  rum: 'ron',
  slo: 'slk',
  tib: 'bod',
  wel: 'cym',
};

// "eng" → "English" (in the app's language), or the code itself where Intl can't name it.
export function formatLanguage(code: string): string {
  const normalized = code.toLowerCase();
  const tag = BIBLIOGRAPHIC_TO_TERMINOLOGY[normalized] ?? normalized;
  try {
    if (typeof Intl.DisplayNames === 'function') {
      const name = new Intl.DisplayNames([i18n.language], { type: 'language' }).of(tag);
      if (name && name.toLowerCase() !== tag) return name;
    }
  } catch {
    // Unknown or malformed code: fall through.
  }
  return code.toUpperCase();
}
