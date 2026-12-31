import { contrastRatio } from '@/theme/contrast';
import { palette } from '@/theme/tokens';

// The knob hangs over the track's edge, so it has to show against the track or the page: a
// wall-colored knob vanished in dark mode.
describe.each(['light', 'dark'] as const)('switch knob, %s', (scheme) => {
  const c = palette[scheme];
  it.each(['accent', 'outline'] as const)('shows with the %s track', (track) => {
    const best = Math.max(contrastRatio(c.knob, c[track]), contrastRatio(c.knob, c.wall));
    expect(best).toBeGreaterThanOrEqual(3);
  });
});
