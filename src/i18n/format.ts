// Locale-aware formatting. Never build dates or numbers by hand in UI code.
import i18n from './index';
import en from './locales/en.json';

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

// Three-letter codes of the languages named in the locale files, which use the two-letter ones.
const TWO_LETTER: Record<string, string> = {
  eng: 'en',
  fra: 'fr',
  deu: 'de',
  spa: 'es',
  ita: 'it',
  por: 'pt',
  rus: 'ru',
  jpn: 'ja',
  zho: 'zh',
  kor: 'ko',
  ara: 'ar',
  nld: 'nl',
  swe: 'sv',
  dan: 'da',
  nor: 'no',
  nob: 'nb',
  nno: 'nn',
  fin: 'fi',
  isl: 'is',
  pol: 'pl',
  ces: 'cs',
  slk: 'sk',
  hun: 'hu',
  ron: 'ro',
  bul: 'bg',
  ell: 'el',
  tur: 'tr',
  ukr: 'uk',
  hrv: 'hr',
  srp: 'sr',
  slv: 'sl',
  lit: 'lt',
  lav: 'lv',
  est: 'et',
  heb: 'he',
  yid: 'yi',
  fas: 'fa',
  hin: 'hi',
  ben: 'bn',
  urd: 'ur',
  pan: 'pa',
  tam: 'ta',
  tel: 'te',
  mar: 'mr',
  guj: 'gu',
  mal: 'ml',
  tha: 'th',
  vie: 'vi',
  ind: 'id',
  msa: 'ms',
  cat: 'ca',
  eus: 'eu',
  glg: 'gl',
  cym: 'cy',
  gle: 'ga',
  lat: 'la',
  epo: 'eo',
  afr: 'af',
  swa: 'sw',
  sqi: 'sq',
  hye: 'hy',
  kat: 'ka',
  mkd: 'mk',
  bos: 'bs',
  bel: 'be',
};

// Hermes (iOS and Android) has no Intl.DisplayNames, so common languages are in the locale files.
// A region without a name of its own follows as a code ("Spanish (MX)"), so editions that differ
// only by region can be told apart.
function languageFromLocale(tag: string): string | null {
  if (isNamedLanguage(tag)) return i18n.t(`languages.${tag}`);
  const [base = '', ...region] = tag.split('-');
  const code = TWO_LETTER[base] ?? base;
  if (!isNamedLanguage(code)) return null;
  const name = i18n.t(`languages.${code}`);
  return region.length > 0 ? `${name} (${region.join('-').toUpperCase()})` : name;
}

function isNamedLanguage(code: string): code is keyof typeof en.languages {
  return Object.hasOwn(en.languages, code);
}

// "eng" → "English" (in the app's language), or the code itself if it has no name.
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
  return languageFromLocale(tag) ?? code.toUpperCase();
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
];

type PastUnit = 'second' | 'minute' | 'hour' | 'day';

// `amount` units ago (amount > 0). Hermes (Android) has no Intl.RelativeTimeFormat, so there the
// phrase comes from the locale files instead.
function ago(amount: number, unit: PastUnit): string {
  if (typeof Intl.RelativeTimeFormat === 'function') {
    return new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' }).format(-amount, unit);
  }
  const options = { count: amount, formatted: formatNumber(amount) };
  switch (unit) {
    case 'second':
      return i18n.t('relativeTime.seconds', options);
    case 'minute':
      return i18n.t('relativeTime.minutes', options);
    case 'hour':
      return i18n.t('relativeTime.hours', options);
    case 'day':
      return i18n.t('relativeTime.days', options);
  }
}

// "5 minutes ago", "yesterday", "3 days ago"; past a week, a date ("Dec 3"; with the year
// when it isn't this year). Times in the future (clock skew) read as now.
export function formatRelativeTime(value: Date | string, now: Date = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  let amount = Math.round((now.getTime() - date.getTime()) / 1000);
  if (amount < 45) {
    return typeof Intl.RelativeTimeFormat === 'function'
      ? new Intl.RelativeTimeFormat(i18n.language, { numeric: 'auto' }).format(0, 'second')
      : i18n.t('relativeTime.now');
  }
  for (const [unit, size] of RELATIVE_STEPS) {
    if (amount < size) return ago(amount, unit as PastUnit);
    amount = Math.round(amount / size);
  }
  return formatDate(
    date,
    date.getFullYear() === now.getFullYear()
      ? { month: 'short', day: 'numeric' }
      : { dateStyle: 'medium' },
  );
}
