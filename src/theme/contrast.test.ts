import { CLOTH_COLORS, COVER_INK } from '@/features/books/covers';

import { contrastRatio } from './contrast';
import { type ColorScheme, type Colors, palette, providerBrand } from './tokens';

// WCAG AA: 4.5:1 for text, 3:1 for graphics that carry meaning (stars, chart bars, control
// outlines, focus marks). Decorative pairs (rule lines, the empty-state spines) aren't listed.
const TEXT = 4.5;
const GRAPHIC = 3;
type Key = keyof Colors;

const textOn: [Key, Key[]][] = [
  ['ink', ['paper', 'shelf']],
  ['fadedInk', ['paper', 'shelf']],
  ['oxblood', ['paper', 'shelf']],
  ['danger', ['paper', 'shelf']],
  ['bottleGreen', ['paper', 'shelf']], // success messages
  ['onOxblood', ['oxblood']], // primary buttons, selected chips and dates
  ['paper', ['bottleGreen', 'oxblood', 'fadedBrick']], // avatar initials
];
const graphicOn: [Key, Key[]][] = [
  ['gilt', ['paper', 'shelf']], // filled stars
  ['oxblood', ['paper', 'shelf']], // histogram bars, focus and selection borders
  ['outline', ['paper', 'shelf']], // text field, date field and switch outlines
  ['ink', ['paper', 'shelf']], // secondary button and checkbox borders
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
    expect(contrastRatio(google.stroke, palette[scheme].paper)).toBeGreaterThanOrEqual(GRAPHIC));
});

it.each(CLOTH_COLORS)('typographic cover text reads on %s', (cloth) => {
  expect(contrastRatio(COVER_INK, cloth)).toBeGreaterThanOrEqual(TEXT);
});

it('computes known ratios', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#777777', '#777777')).toBe(1);
});
