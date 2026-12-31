import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { Avatar } from './avatar';

jest.mock('@/lib/env', () => ({ env: { supabaseUrl: 'http://localhost' } }));

it('spreads people without a photo over three colors', async () => {
  const names = Array.from({ length: 30 }, (_, i) => `Reader ${i}`);
  const seen = new Set<unknown>();
  for (const name of names) {
    const view = await render(<Avatar name={name} />);
    const root = screen.root;
    seen.add(StyleSheet.flatten(root?.props.style).backgroundColor);
    await view.unmount();
  }
  expect(seen.size).toBe(3);
});
