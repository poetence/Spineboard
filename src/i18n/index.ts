// i18n setup. To add a language:
//   1. Copy locales/en.json to locales/<code>.json and translate the values (never the keys).
//   2. Register it in `resources` below.
//   3. `npm test` checks the new file has exactly the same keys and placeholders as English.
// Right-to-left languages (ar, he, fa, ur) work as long as styles use start/end instead of
// left/right (see CLAUDE.md "Internationalization").
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';

export const resources = {
  en: { translation: en },
} as const;

export type SupportedLanguage = keyof typeof resources;
export const supportedLanguages = Object.keys(resources) as SupportedLanguage[];
export const defaultLanguage: SupportedLanguage = 'en';

function isSupported(code: string): code is SupportedLanguage {
  return (supportedLanguages as string[]).includes(code);
}

// Pick the first device language we support, matching "pt-BR" before "pt".
export function pickLanguage(deviceLanguageTags: readonly string[]): SupportedLanguage {
  for (const tag of deviceLanguageTags) {
    if (isSupported(tag)) return tag;
    const base = tag.split('-')[0];
    if (base && isSupported(base)) return base;
  }
  return defaultLanguage;
}

export function deviceLanguage(): SupportedLanguage {
  return pickLanguage(getLocales().map((l) => l.languageTag));
}

if (!i18n.isInitialized) {
  // `use` here is the instance method, not i18next's named `use` export.
  // eslint-disable-next-line import/no-named-as-default-member
  void i18n.use(initReactI18next).init({
    resources,
    lng: deviceLanguage(),
    fallbackLng: defaultLanguage,
    supportedLngs: supportedLanguages,
    interpolation: { escapeValue: false }, // React already escapes
    returnNull: false,
  });
}

export default i18n;
