import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { LinkRow } from './link-row';

it('opens on press, and reads out how many are waiting', async () => {
  const open = jest.fn();
  await render(<LinkRow label="Follow requests" count={2} onPress={open} />);
  await fireEvent.press(screen.getByRole('link', { name: 'Follow requests, 2' }));
  expect(open).toHaveBeenCalledTimes(1);
});

it('shows no count when nothing is waiting', async () => {
  await render(<LinkRow label="Follow requests" count={0} onPress={jest.fn()} />);
  expect(screen.getByRole('link', { name: 'Follow requests' })).toBeOnTheScreen();
  expect(screen.queryByText('0')).toBeNull();
});
