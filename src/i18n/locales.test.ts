import { APP_ERROR_STATUS } from '@shared/errors';

import en from './locales/en.json';
import { pickLanguage, resources } from './index';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') acc[path] = value;
    else Object.assign(acc, flatten(value, path));
    return acc;
  }, {});
}

const placeholders = (s: string) => [...s.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();
const english = flatten(en as Tree);

describe.each(Object.entries(resources))('locale %s', (_code, { translation }) => {
  const strings = flatten(translation as Tree);

  it('has exactly the same keys as English', () => {
    expect(Object.keys(strings).sort()).toEqual(Object.keys(english).sort());
  });

  it('keeps the same {{placeholders}} as English', () => {
    for (const [key, value] of Object.entries(strings)) {
      expect({ key, placeholders: placeholders(value) }).toEqual({
        key,
        placeholders: placeholders(english[key] ?? ''),
      });
    }
  });

  it('has no empty strings', () => {
    expect(Object.entries(strings).filter(([, v]) => v.trim() === '')).toEqual([]);
  });
});

describe('error translations', () => {
  it('cover every API error code', () => {
    for (const code of [...Object.keys(APP_ERROR_STATUS), 'network']) {
      expect(english[`errors.${code}`]).toBeTruthy();
    }
  });
});

describe('pickLanguage', () => {
  it('falls back to English for unsupported languages', () => {
    expect(pickLanguage(['xx-YY'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });

  it('matches a base language from a regional tag', () => {
    expect(pickLanguage(['en-GB'])).toBe('en');
  });
});
