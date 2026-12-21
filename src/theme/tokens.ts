// Design tokens. Palette and type pairing come from docs/PLAN.md §6. Change them here only:
// contrast.test.ts checks every pairing the UI uses against WCAG AA.

export const palette = {
  light: {
    paper: '#F5EFE3',
    shelf: '#EBE3D3',
    ink: '#1E1A16',
    fadedInk: '#6B6158',
    // Dividers only (decorative). Anything that marks out a control uses outline.
    rule: '#D9CFBD',
    outline: '#8A7F70',
    oxblood: '#8E2C24',
    onOxblood: '#FBF7F0',
    gilt: '#A77A27',
    bottleGreen: '#2E4B3C',
    fadedBrick: '#965949',
    danger: '#9B2C1F',
  },
  dark: {
    paper: '#15110E',
    shelf: '#221C17',
    ink: '#EEE6D6',
    fadedInk: '#A89D8F',
    rule: '#3A322B',
    outline: '#6F675F',
    oxblood: '#CD665B',
    onOxblood: '#15110E',
    gilt: '#D4A94F',
    bottleGreen: '#6E9C80',
    fadedBrick: '#C98B78',
    danger: '#E07A6B',
  },
} as const;

export type ColorScheme = keyof typeof palette;

// Sign-in provider buttons wear the provider's required colors, not our palette (Google's
// Sign in with Google branding guidelines, custom button, light and dark themes).
export const providerBrand = {
  google: {
    light: { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' },
    dark: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
  },
} as const satisfies Record<
  string,
  Record<ColorScheme, { fill: string; stroke: string; text: string }>
>;

// What shows through the clear parts of a transparent profile photo, in both themes (web draws
// the image on it before upload; native photos keep transparency and sit on it), so a logo
// looks the same everywhere.
export const PHOTO_BACKDROP = palette.light.paper;
export type Colors = { [K in keyof (typeof palette)['light']]: string };

export const fontFamily = {
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_400Regular_Italic',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemiBold: 'InstrumentSans_600SemiBold',
} as const;

export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 4,
  md: 8,
  lg: 14,
  pill: 999,
} as const;

// Font sizes are in points and scale with the OS text-size setting (allowFontScaling stays on).
export const typeScale = {
  hero: { fontFamily: fontFamily.display, fontSize: 40, lineHeight: 46 },
  title: { fontFamily: fontFamily.display, fontSize: 28, lineHeight: 34 },
  heading: { fontFamily: fontFamily.display, fontSize: 21, lineHeight: 27 },
  body: { fontFamily: fontFamily.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fontFamily.bodyMedium, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18 },
  quote: { fontFamily: fontFamily.displayItalic, fontSize: 18, lineHeight: 26 },
} as const;

export type TypeVariant = keyof typeof typeScale;

export const maxContentWidth = 560;
