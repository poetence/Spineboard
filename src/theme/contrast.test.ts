import { CLOTH_COLORS, COVER_INK } from '@/features/books/covers';

import { MIDDLE_STOP, SPILL } from '@/components/ui/spotlight';
import { COVER_ASPECT } from '@/features/books/book-cover';

import { contrastRatio } from './contrast';
import { type ColorScheme, type Colors, palette, providerBrand, spotlightLook } from './tokens';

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
  // Frames on the wall, and the frame marks on the "How was it?" buttons.
  ['loved', ['wall', 'raised']],
  ['fine', ['wall', 'raised']],
  ['disliked', ['wall', 'raised']],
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

describe.each(
  (['google', 'apple'] as const).flatMap((p) =>
    (Object.keys(palette) as ColorScheme[]).map((scheme) => [p, scheme] as const),
  ),
)('%s button, %s', (provider, scheme) => {
  const brand = providerBrand[provider][scheme];
  it('label meets 4.5:1 on its fill', () =>
    expect(contrastRatio(brand.text, brand.fill)).toBeGreaterThanOrEqual(TEXT));
  it('outline meets 3:1 on the page', () =>
    expect(contrastRatio(brand.stroke, palette[scheme].wall)).toBeGreaterThanOrEqual(GRAPHIC));
});

// Titles and authors under a lit cover sit on the light's outer half, at most its middle color.
describe.each(Object.keys(palette) as ColorScheme[])('text over the light, %s', (scheme) => {
  const colors: Colors = palette[scheme];
  const [r, g, b, alpha] = spotlightLook[scheme].middle.match(/[\d.]+/g)!.map(Number);
  const lit = `#${[r!, g!, b!]
    .map((c, i) => {
      const wall = parseInt(colors.wall.slice(1 + i * 2, 3 + i * 2), 16);
      return Math.round(c * alpha! + wall * (1 - alpha!))
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
  it.each(['ink', 'mutedInk', 'loved', 'fine', 'disliked'] as const)('%s meets 4.5:1', (key) =>
    expect(contrastRatio(colors[key], lit)).toBeGreaterThanOrEqual(TEXT),
  );
});

// The narrowest lit cover is half of a 320pt phone's column; its title starts 12pt below it.
it.each([128, 140, 150, 180])('text under a %ipt lit cover is on the outer half', (width) => {
  const half = (width * COVER_ASPECT) / 2;
  expect((half + 12) / (half + SPILL)).toBeGreaterThanOrEqual(MIDDLE_STOP);
});

it.each(CLOTH_COLORS)('typographic cover text reads on %s', (cloth) => {
  expect(contrastRatio(COVER_INK, cloth)).toBeGreaterThanOrEqual(TEXT);
});

it('computes known ratios', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#777777', '#777777')).toBe(1);
});
