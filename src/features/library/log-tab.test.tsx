// The Log tab: the book you're reading, dated when we know the date, and Finish for each one.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import '@/i18n';
import Log from '@/app/(app)/(tabs)/log';

const mockWork = (id: string, title: string) => ({
  work: { id, title, author: 'An Author', cover_id: null },
});
let mockSince: Record<string, string> | undefined;
jest.mock('./queries', () => ({
  useShelf: () => ({ data: [mockWork('w1', 'Dune'), mockWork('w2', 'Emma')] }),
  useReadingSince: () => ({ data: mockSince }),
}));
jest.mock('@/features/auth/auth-provider', () => ({ useUserId: () => 'me' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));

it('dates the books it can, and finishes the one you choose', async () => {
  mockSince = { w1: '2026-12-02', w2: '2026-12-05' };
  await render(<Log />);
  expect(screen.getAllByText(/^Started/)).toHaveLength(2);
  expect(screen.getByRole('button', { name: /^Emma, by An Author, Started/ })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Finish Emma' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/log-read', params: { workId: 'w2' } });
});

it('still shows the books when their dates fail to load', async () => {
  mockSince = undefined;
  await render(<Log />);
  expect(screen.getByRole('button', { name: 'Finish Dune' })).toBeOnTheScreen();
  expect(screen.queryByText(/^Started/)).toBeNull();
});
