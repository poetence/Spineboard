// Design tokens, from docs/REDESIGN.md: "After hours" (dark) and "Daylight" (light). Change them
// here only: contrast.test.ts checks every pairing the UI uses against WCAG AA.

export const palette = {
  light: {
    wall: '#F6E9F0', // page background
    surface: '#FFFFFF', // fields, tiles, cards
    raised: '#FFFFFF', // secondary buttons, the selected segment
    track: '#EAD6E3', // behind a segmented control
    ink: '#2B1233',
    mutedInk: '#6D5272',
    // Dividers only (decorative). Anything that marks out a control uses outline.
    rule: '#DDC5D6',
    outline: '#8E6C91',
    accent: '#B51F63', // actions, links, stars, focus and selection
    onAccent: '#FFFFFF',
    // How a ranked book felt. Always paired with a word or a position, never color alone.
    loved: '#B51F63',
    fine: '#7443B5',
    disliked: '#3F6699',
    knob: '#FFFFFF', // the moving part of a switch
    success: '#2C6B45',
    danger: '#A3261C',
    // The tab bar: plum in both modes, like the gallery floor.
    bar: '#2B1233',
    onBar: '#D9C4DC',
    onBarActive: '#FF9EC2',
  },
  dark: {
    wall: '#1B1220',
    surface: '#2A1D31',
    raised: '#3A2843',
    track: '#2A1D31',
    ink: '#F7EEF4',
    mutedInk: '#BBA8BD',
    rule: '#42304A',
    outline: '#8C7593',
    accent: '#FF9EC2',
    onAccent: '#2A0E1C',
    loved: '#FF9EC2',
    fine: '#C9A3F0',
    disliked: '#7FA6D9',
    knob: '#F7EEF4',
    success: '#8FCFA3',
    danger: '#FF8F86',
    bar: '#1B1220',
    onBar: '#BBA8BD',
    onBarActive: '#FF9EC2',
  },
} as const;

export type ColorScheme = keyof typeof palette;

// Sign-in provider buttons wear the provider's required colors, not our palette (Apple's
// Sign in with Apple guidelines; Google's Sign in with Google branding guidelines, custom button, light and dark themes).
export const providerBrand = {
  // Sign in with Apple: the black button on light pages, the white one on dark (no outline needed).
  apple: {
    light: { fill: '#000000', stroke: '#000000', text: '#FFFFFF' },
    dark: { fill: '#FFFFFF', stroke: '#FFFFFF', text: '#000000' },
  },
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
export const PHOTO_BACKDROP = palette.light.wall;
// A cover is an object on the wall: a thin edge, because many real covers are nearly black or
// nearly white and would melt into it, and a shadow that lifts large covers more than small ones.
export const coverLook = {
  light: {
    edge: 'rgba(43, 18, 51, 0.16)',
    small: '0px 1px 3px rgba(60, 10, 60, 0.3)',
    large: '0px 1px 2px rgba(60, 10, 60, 0.35), 0px 14px 18px -5px rgba(70, 20, 75, 0.35)',
  },
  dark: {
    edge: 'rgba(255, 255, 255, 0.18)',
    small: '0px 1px 3px rgba(0, 0, 0, 0.5)',
    large: '0px 2px 2px rgba(0, 0, 0, 0.4), 0px 16px 22px -4px rgba(0, 0, 0, 0.55)',
  },
} as const satisfies Record<ColorScheme, { edge: string; small: string; large: string }>;

// The light behind a cover that matters (components/ui/spotlight.tsx): a lamp's pool at night, sun
// on the wall by day. Text can sit over its outer half, from `middle` outwards.
export const spotlightLook = {
  light: {
    core: 'rgba(255, 255, 255, 1)',
    middle: 'rgba(255, 250, 252, 0.75)',
    edge: 'rgba(255, 250, 252, 0)',
    lamp: null,
    lampGlow: undefined,
  },
  dark: {
    core: 'rgba(172, 104, 174, 0.95)',
    middle: 'rgba(110, 62, 118, 0.6)',
    edge: 'rgba(110, 62, 118, 0)',
    lamp: '#FFD9E7',
    lampGlow: '0px 0px 18px 4px rgba(255, 190, 215, 0.55)',
  },
} as const;

export type Colors = { [K in keyof (typeof palette)['light']]: string };

export const fontFamily = {
  display: 'FamiljenGrotesk_700Bold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  bodySemiBold: 'Figtree_600SemiBold',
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
  sm: 3,
  md: 4,
  lg: 6,
  // People, dates and progress tracks only.
  pill: 999,
} as const;

// Font sizes are in points and scale with the OS text-size setting (allowFontScaling stays on).
export const typeScale = {
  hero: { fontFamily: fontFamily.display, fontSize: 40, lineHeight: 44, letterSpacing: -0.8 },
  // A book's title on its own page, on a wide window.
  poster: { fontFamily: fontFamily.display, fontSize: 60, lineHeight: 64, letterSpacing: -1.2 },
  title: { fontFamily: fontFamily.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: fontFamily.display, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  lead: { fontFamily: fontFamily.body, fontSize: 18, lineHeight: 26 },
  body: { fontFamily: fontFamily.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fontFamily.bodySemiBold, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fontFamily.bodyMedium, fontSize: 15, lineHeight: 20 },
  caption: { fontFamily: fontFamily.body, fontSize: 14, lineHeight: 19 },
} as const;

export type TypeVariant = keyof typeof typeScale;

export const maxContentWidth = 560;

// Wide web windows (useWide): the header's links replace the tabs, and Home, the wall and the book
// page use the width. Everything else keeps the readable column.
export const wideBreakpoint = 900;
export const wideContentWidth = 1280;
export const widePadding = 40;
