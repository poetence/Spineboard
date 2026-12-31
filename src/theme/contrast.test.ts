import { CLOTH_COLORS, COVER_INK } from '@/features/books/covers';

import { contrastRatio } from './contrast';
import { type ColorScheme, type Colors, palette, providerBrand } from './tokens';

// WCAG AA: 4.5:1 for text, 3:1 for graphics that carry meaning (stars, chart bars, control
// outlines, focus marks). Decorative pairs (rule lines, the empty-state spines) aren't listed.
const TEXT = 4.5;
const GRAPHIC = 3;
type Key = keyof Colors;

const textOn: [Key, Key[]][] = [
  ['ink', ['wall', 'surface', 'raised']], // raised: secondary buttons, the selected segment
  ['mutedInk', ['wall', 'surface', 'track']], // track: the other segments
  ['accent', ['wall', 'surface']],
  ['danger', ['wall', 'surface']],
  ['success', ['wall', 'surface']],
  ['loved', ['wall', 'surface']], // scores and bucket headings
  ['fine', ['wall', 'surface']],
  ['disliked', ['wall', 'surface']],
  ['onAccent', ['accent', 'danger']], // primary and danger buttons, selected chips and dates
  ['wall', ['loved', 'fine', 'disliked', 'ink']], // avatar initials, rank chips
  ['onBar', ['bar']],
  ['onBarActive', ['bar']],
];
const graphicOn: [Key, Key[]][] = [
  ['accent', ['wall', 'surface']], // filled stars, histogram bars, focus and selection borders
  ['outline', ['wall', 'surface', 'track']], // field, switch and selected segment outlines
  ['ink', ['wall', 'surface']], // checkbox borders
];

describe.each(Object.keys(palette) as ColorScheme[])('%s palette', (scheme) => {
  const colors: Colors = palette[scheme];
  it.each(textOn.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))(
    'text %s on %s meets 4.5:1',
    (fg, bg) => expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(TEXT),
  );
  it.each(graphicOn.flatMap(([fg, bgs]) => bgs.map((bg) => [fg, bg] as const)))(
    'graphic %s on %s meets 3:1',
    (fg, bg) => expect(contrastRatio(colors[fg], colors[bg])).toBeGreaterThanOrEqual(GRAPHIC),
  );
});

describe.each(Object.keys(palette) as ColorScheme[])('Google button, %s', (scheme) => {
  const google = providerBrand.google[scheme];
  it('label meets 4.5:1 on its fill', () =>
    expect(contrastRatio(google.text, google.fill)).toBeGreaterThanOrEqual(TEXT));
  it('outline meets 3:1 on the page', () =>
    expect(contrastRatio(google.stroke, palette[scheme].wall)).toBeGreaterThanOrEqual(GRAPHIC));
});

it.each(CLOTH_COLORS)('typographic cover text reads on %s', (cloth) => {
  expect(contrastRatio(COVER_INK, cloth)).toBeGreaterThanOrEqual(TEXT);
});

it('computes known ratios', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#777777', '#777777')).toBe(1);
});
