import { formatLanguage } from './format';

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
});
