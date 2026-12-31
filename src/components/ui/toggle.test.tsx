import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import * as scheme from '@/hooks/use-color-scheme';
import { contrastRatio } from '@/theme/contrast';
import { palette } from '@/theme/tokens';

import { Toggle } from './toggle';

jest.mock('@/hooks/use-color-scheme', () => ({ useColorScheme: jest.fn() }));

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});

describe.each(['light', 'dark'] as const)('switch knob, %s', (mode) => {
  const c = palette[mode];
  beforeEach(() => jest.mocked(scheme.useColorScheme).mockReturnValue(mode));

  it.each([true, false])('shows inside the iOS track (on: %s)', async (value) => {
    Platform.OS = 'ios';
    await render(<Toggle value={value} accessibilityLabel="Private" />);
    const { thumbTintColor } = screen.getByRole('switch').props;
    expect(contrastRatio(thumbTintColor, value ? c.accent : c.outline)).toBeGreaterThanOrEqual(3);
  });

  // Elsewhere the knob hangs over the track's edge: a wall-colored one vanished in dark mode.
  it.each(['accent', 'outline'] as const)('shows over the %s track or the page', (track) => {
    const best = Math.max(contrastRatio(c.knob, c[track]), contrastRatio(c.knob, c.wall));
    expect(best).toBeGreaterThanOrEqual(3);
  });
});
