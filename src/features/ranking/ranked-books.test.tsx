import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { BookLinks } from '@/features/books/open-book';

import type { RankedBook } from './queries';
import { RankedBooks } from './ranked-books';
import { WallPreview } from './wall-preview';

jest.mock('@/lib/env', () => ({ env: { supabaseUrl: 'http://localhost' } }));
jest.mock('./queries', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-secure-store', () => ({ getItem: () => null, setItem: () => {} }));

const books = (count: number): RankedBook[] =>
  Array.from({ length: count }, (_, i) => ({
    workId: `w${i + 1}`,
    bucket: 'loved',
    position: i,
    overallRank: i + 1,
    bucketSize: count,
    score: null,
    work: { id: `w${i + 1}`, title: `Book ${i + 1}`, author: null, cover_id: null },
  }));

const measure = () =>
  fireEvent(screen.root!, 'layout', { nativeEvent: { layout: { width: 342, height: 0 } } });
const hung = () => screen.getAllByRole('button', { name: /^Number \d+/ }).length;

describe('RankedBooks', () => {
  it('hangs a page of a long ranking, then more, in rank order', async () => {
    await render(<RankedBooks books={books(120)} />);
    await measure();
    const first = hung();
    expect(first).toBeGreaterThanOrEqual(50);
    expect(first).toBeLessThan(60);
    await fireEvent.press(screen.getByRole('button', { name: 'Show more' }));
    expect(hung()).toBeGreaterThanOrEqual(100);
    await fireEvent.press(screen.getByRole('button', { name: 'Show more' }));
    expect(hung()).toBe(120);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('has no Show more when the last row already shows every book', async () => {
    await render(<RankedBooks books={books(51)} />);
    await measure();
    expect(hung()).toBe(51);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it.each([
    [null, { pathname: '/book/[id]', params: { id: 'w1' } }],
    ['ada', { pathname: '/u/[username]/book/[workId]', params: { username: 'ada', workId: 'w1' } }],
  ])('covers lead a reader (public pages of: %s) somewhere they can open', async (owner, to) => {
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    router.push.mockClear();
    await render(
      <BookLinks username={owner}>
        <RankedBooks books={books(3)} />
      </BookLinks>,
    );
    await measure();
    await fireEvent.press(screen.getByRole('button', { name: /^Number 1:/ }));
    await fireEvent.press(screen.getByRole('tab', { name: 'List' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Number 1: Book 1' }));
    expect(router.push.mock.calls).toEqual([[to], [to]]);
    await fireEvent.press(screen.getByRole('tab', { name: 'Wall' }));
  });

  it('switches to the list', async () => {
    await render(<RankedBooks books={books(3)} />);
    await measure();
    await fireEvent.press(screen.getByRole('tab', { name: 'List' }));
    expect(screen.getByRole('button', { name: 'Number 3: Book 3' })).toBeOnTheScreen();
  });
});

describe('WallPreview', () => {
  it.each([
    [1, 1],
    [2, 2],
    [4, 4],
    [40, 6],
  ])('of %i books hangs %i', async (count, shown) => {
    await render(<WallPreview books={books(count)} />);
    await measure();
    expect(hung()).toBe(shown);
  });

  it('is nothing without ranked books', async () => {
    await render(<WallPreview books={[]} />);
    expect(screen.toJSON()).toBeNull();
  });
});
