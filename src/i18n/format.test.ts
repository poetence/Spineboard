import { formatLanguage, formatRelativeTime } from './format';

describe('formatLanguage', () => {
  it('names ISO 639-2 codes, including bibliographic ones', () => {
    expect(formatLanguage('eng')).toBe('English');
    expect(formatLanguage('fre')).toBe('French');
    expect(formatLanguage('ger')).toBe('German');
    expect(formatLanguage('en')).toBe('English');
  });

  it('falls back to the code for anything it cannot name', () => {
    expect(formatLanguage('zzz')).toBe('ZZZ');
    expect(formatLanguage('not a code')).toBe('NOT A CODE');
  });

  describe('without Intl.DisplayNames (Hermes)', () => {
    const original = Intl.DisplayNames;
    beforeAll(() => {
      Object.defineProperty(Intl, 'DisplayNames', { value: undefined, configurable: true });
    });
    afterAll(() => {
      Object.defineProperty(Intl, 'DisplayNames', { value: original, configurable: true });
    });

    it('uses the locale strings', () => {
      expect(formatLanguage('eng')).toBe('English');
      expect(formatLanguage('fre')).toBe('French');
      expect(formatLanguage('en')).toBe('English');
      expect(formatLanguage('pt-BR')).toBe('Brazilian Portuguese');
      expect(formatLanguage('zh-CN')).toBe('Chinese (China)');
      expect(formatLanguage('zh-TW')).toBe('Chinese (Taiwan)');
      expect(formatLanguage('es-MX')).toBe('Spanish (MX)');
      expect(formatLanguage('grc')).toBe('Ancient Greek');
    });

    it('falls back to the code for anything it cannot name', () => {
      expect(formatLanguage('zzz')).toBe('ZZZ');
    });
  });
});

describe('formatRelativeTime', () => {
  const now = new Date('2026-12-20T12:00:00Z');
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);

  it('says now for the last few seconds', () => {
    expect(formatRelativeTime(ago(10), now)).toBe('now');
  });

  it('uses the largest unit under a week', () => {
    expect(formatRelativeTime(ago(5 * 60), now)).toBe('5 minutes ago');
    expect(formatRelativeTime(ago(3 * 3600), now)).toBe('3 hours ago');
    expect(formatRelativeTime(ago(24 * 3600), now)).toBe('yesterday');
    expect(formatRelativeTime(ago(3 * 86400), now)).toBe('3 days ago');
  });

  it('switches to a date after a week, with the year only when it differs', () => {
    expect(formatRelativeTime(ago(10 * 86400), now)).toBe('Dec 10');
    expect(formatRelativeTime('2025-06-01T12:00:00Z', now)).toBe('Jun 1, 2025');
  });

  describe('without Intl.RelativeTimeFormat (Hermes)', () => {
    const original = Intl.RelativeTimeFormat;
    // Simulates an engine that lacks it.
    beforeAll(() => {
      Object.defineProperty(Intl, 'RelativeTimeFormat', { value: undefined, configurable: true });
    });
    afterAll(() => {
      Object.defineProperty(Intl, 'RelativeTimeFormat', { value: original, configurable: true });
    });

    it('uses the locale strings', () => {
      expect(formatRelativeTime(ago(10), now)).toBe('now');
      expect(formatRelativeTime(ago(60), now)).toBe('1 minute ago');
      expect(formatRelativeTime(ago(3 * 3600), now)).toBe('3 hours ago');
      expect(formatRelativeTime(ago(24 * 3600), now)).toBe('yesterday');
      expect(formatRelativeTime(ago(3 * 86400), now)).toBe('3 days ago');
    });
  });

  it('treats future times as now', () => {
    expect(formatRelativeTime(ago(-600), now)).toBe('now');
  });
});
