import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import type { RankedBook } from './queries';
import { hangBooks, WallKey, WallRowView } from './ranked-wall';

jest.mock('@/lib/env', () => ({ env: { supabaseUrl: 'http://localhost' } }));
jest.mock('./queries', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const book = (
  n: number,
  title: string,
  bucket: RankedBook['bucket'],
  score: number | null,
): RankedBook => ({
  workId: `w${n}`,
  bucket,
  position: n,
  overallRank: n,
  bucketSize: 1,
  score,
  work: { id: `w${n}`, title, author: null, cover_id: null },
});
const BOOKS = [book(1, 'Circe', 'loved', 9.4), book(2, 'Dune', 'fine', null)];

it('hangs every book once, best first', () => {
  const many = Array.from({ length: 30 }, (_, i) => book(i + 1, `B${i}`, 'loved', null));
  const hung = hangBooks(many, 342).flat();
  expect(hung.map((h) => h.book.overallRank)).toEqual(many.map((b) => b.overallRank));
});

it('says the rank, title, score and feeling, and opens the book', async () => {
  await render(<WallRowView row={hangBooks(BOOKS, 342)[0]!} alone />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'Number 1: Circe, scored 9.4. Loved it' }),
  );
  const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/book/[id]', params: { id: 'w1' } });
  expect(screen.getByRole('button', { name: 'Number 2: Dune. It was fine' })).toBeOnTheScreen();
});

it('explains only the feelings on the wall', async () => {
  await render(<WallKey books={BOOKS} />);
  expect(screen.getByText('Loved it')).toBeOnTheScreen();
  expect(screen.getByText('It was fine')).toBeOnTheScreen();
  expect(screen.queryByText('Didn’t like it')).toBeNull();
});
