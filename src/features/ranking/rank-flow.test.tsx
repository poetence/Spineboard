import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { ApiError } from '@/lib/api';

import type { RankedBook } from './queries';
import { RankFlow } from './rank-flow';

const mockCallFunction = jest.fn();

jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, callFunction: (...args: unknown[]) => mockCallFunction(...args) };
});
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
// The result screen reads the refreshed list: it stays loading so tests stop at the submit, or
// fails when mockListFails is set.
let mockListFails = false;
// Rows a table answers with; a table with none stays pending.
let mockTables: Record<string, unknown[]> = {};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: () => query,
        returns: () => query,
        then: (
          resolve: (r: { data: unknown[]; error: null }) => void,
          reject: (e: Error) => void,
        ) => {
          if (mockListFails) reject(new Error('offline'));
          else if (mockTables[table]) resolve({ data: mockTables[table], error: null });
        },
      };
      return query;
    },
  },
}));
jest.mock('@/features/auth/auth-provider', () => ({ useUserId: () => 'me' }));
// Most tests are about the answers, so they run with reduce motion on (each pick lands at once).
// The motion test turns it off.
let mockReducedMotion = true;
jest.mock('@/hooks/use-reduced-motion', () => ({ useReducedMotion: () => mockReducedMotion }));
const mockHaptics = { select: jest.fn(), tap: jest.fn(), success: jest.fn() };
jest.mock('@/lib/haptics', () => ({
  get haptics() {
    return mockHaptics;
  },
}));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true },
}));

const work = (id: string, title: string) => ({
  id,
  title,
  cover_id: null,
  author: null,
});

function book(id: string, title: string, position: number): RankedBook {
  return {
    workId: id,
    bucket: 'loved',
    position,
    overallRank: position + 1,
    bucketSize: 0,
    score: null,
    work: work(id, title),
  };
}

const SUBJECT = work('new', 'The New Book');
// Loved bucket, best first: a b c (the first question is about "b").
const LIST = [book('a', 'Alpha', 0), book('b', 'Bravo', 1), book('c', 'Charlie', 2)];

// gcTime Infinity: no garbage-collection timers, which would keep Jest from exiting.
let client: QueryClient;

function renderFlow(reload = jest.fn()) {
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <RankFlow subject={SUBJECT} ranked={LIST} version={7} rating={4.5} reload={reload} />
    </QueryClientProvider>,
  );
}

// Two taps handled before React re-renders (a real double tap): both clicks in one act().
async function doubleTap(element: ReturnType<typeof screen.getByRole>) {
  const onClick = element.props.onClick as (event: unknown) => void;
  const event = { nativeEvent: {}, persist: () => {}, preventDefault: () => {} };
  await act(async () => {
    onClick(event);
    onClick(event);
  });
}

// Lets finished queries reach the screen (TanStack Query notifies on a timer).
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

beforeEach(() => {
  mockCallFunction.mockReset();
  mockListFails = false;
  mockTables = {};
});
afterEach(() => client.clear());

describe('RankFlow', () => {
  it('suggests a bucket from the rating, then asks against the middle book', async () => {
    await renderFlow();
    expect(screen.getByText('Suggested from your rating')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    expect(screen.getByText('Which did you like more?')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'I liked Bravo more' })).toBeOnTheScreen();
    expect(screen.getByText('At most 2 more questions')).toBeOnTheScreen();
  });

  it('submits the position its answers lead to, with the comparison log and version', async () => {
    mockCallFunction.mockResolvedValue({ version: 8 });
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    // Better than Bravo, worse than Alpha → second place.
    await fireEvent.press(screen.getByRole('button', { name: 'I liked The New Book more' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Alpha more' }));
    await waitFor(() =>
      expect(mockCallFunction).toHaveBeenCalledWith('rank-insert', {
        workId: 'new',
        bucket: 'loved',
        position: 1,
        expectedVersion: 7,
        comparisons: [
          { opponentWorkId: 'b', outcome: 'subject_better' },
          { opponentWorkId: 'a', outcome: 'opponent_better' },
        ],
      }),
    );
  });

  it('undo goes back one question', async () => {
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked The New Book more' }));
    expect(screen.getByRole('button', { name: 'I liked Alpha more' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'I liked Bravo more' })).toBeOnTheScreen();
  });

  it('on a 409, reloads and replays the answers that still apply', async () => {
    // Another device removed Alpha: the bucket is now b c, at version 8.
    const reload = jest.fn().mockResolvedValue({
      ranked: [book('b', 'Bravo', 0), book('c', 'Charlie', 1)],
      version: 8,
    });
    mockCallFunction
      .mockRejectedValueOnce(new ApiError('ranking_conflict', []))
      .mockResolvedValueOnce({ version: 9 });
    await renderFlow(reload);
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    // Worse than Bravo, better than Charlie → third place of a b c.
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Bravo more' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked The New Book more' }));

    // In b c the middle book is c, which we already know about; then b, also known. So the
    // flow resubmits without asking anything new: between b and c.
    await waitFor(() => expect(mockCallFunction).toHaveBeenCalledTimes(2));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(mockCallFunction).toHaveBeenLastCalledWith('rank-insert', {
      workId: 'new',
      bucket: 'loved',
      position: 1,
      expectedVersion: 8,
      comparisons: [
        { opponentWorkId: 'c', outcome: 'subject_better' },
        { opponentWorkId: 'b', outcome: 'opponent_better' },
      ],
    });
  });

  it('if the list cannot load after placing, says the book is placed and offers a retry', async () => {
    mockListFails = true;
    mockCallFunction.mockResolvedValue({ version: 8 });
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'It was fine' }));
    expect(
      await screen.findByText(
        'Your book is placed, but we couldn’t load your list. Check your connection and try again.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Done' })).toBeOnTheScreen();
    expect(mockCallFunction).toHaveBeenCalledTimes(1);
  });

  it('after placing, offers the next unranked read', async () => {
    const raw = (id: string, title: string) => ({
      id,
      title,
      default_cover_id: null,
      work_authors: [],
    });
    mockTables = {
      ranked_books: [
        {
          work_id: 'new',
          bucket: 'fine',
          position: 0,
          overall_rank: 1,
          bucket_size: 1,
          score: null,
          works: raw('new', 'The New Book'),
        },
      ],
      shelf_entries: [
        { status: 'read', updated_at: '2026-01-02', works: raw('new', 'The New Book') },
        { status: 'read', updated_at: '2026-01-01', works: raw('next', 'Next Up') },
      ],
    };
    mockCallFunction.mockResolvedValue({ version: 8 });
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'It was fine' }));
    // Not before the new version is in too: ranking the next book against the old one would
    // report a conflict that never happened.
    await waitFor(() => expect(client.getQueryData(['ranking', 'list', 'me'])).toHaveLength(1));
    await settle();
    expect(screen.queryByRole('button', { name: /Rank the next one/ })).toBeNull();
    await act(async () => void client.setQueryData(['ranking', 'version', 'me'], 8));
    const next = await screen.findByRole('button', { name: 'Rank the next one (1 left)' });
    await fireEvent.press(next);
    const { router } = jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router');
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/rank', params: { workId: 'next' } });
    expect(screen.getByRole('button', { name: 'Done' })).toBeOnTheScreen();
  });

  it('says the rank and score of the books around the placed one', async () => {
    const row = (id: string, title: string, rank: number, score: number) => ({
      work_id: id,
      bucket: 'fine',
      position: rank - 1,
      overall_rank: rank,
      bucket_size: 3,
      score,
      works: { id, title, default_cover_id: null, work_authors: [] },
    });
    mockTables = {
      ranked_books: [
        row('a', 'Alpha', 1, 6.9),
        row('new', 'The New Book', 2, 5.5),
        row('b', 'Bravo', 3, 4),
      ],
      shelf_entries: [],
    };
    mockCallFunction.mockResolvedValue({ version: 8 });
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'It was fine' }));
    await waitFor(() => expect(client.getQueryData(['ranking', 'list', 'me'])).toHaveLength(3));
    await act(async () => void client.setQueryData(['ranking', 'version', 'me'], 8));
    const above = await screen.findByLabelText('Just above. Number 1: Alpha, scored 6.9');
    expect(above.props.role).toBe('group');
    expect(screen.getByLabelText('Just below. Number 3: Bravo, scored 4.0')).toBeOnTheScreen();
  });

  it('a double tap on the last answer submits once', async () => {
    mockCallFunction.mockResolvedValue({ version: 8 });
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked The New Book more' }));
    await doubleTap(screen.getByRole('button', { name: 'I liked Alpha more' }));
    await waitFor(() => expect(mockCallFunction).toHaveBeenCalled());
    expect(mockCallFunction).toHaveBeenCalledTimes(1);
  });

  it('a double tap on an earlier answer counts once', async () => {
    await renderFlow();
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    await doubleTap(screen.getByRole('button', { name: 'I liked The New Book more' }));
    // One answer: now asked about Alpha (not already placed at the top).
    expect(screen.getByRole('button', { name: 'I liked Alpha more' })).toBeOnTheScreen();
    expect(mockCallFunction).not.toHaveBeenCalled();
  });

  it('if the reload after a 409 fails, says so and lets the user try again', async () => {
    const reload = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ranked: LIST, version: 8 });
    mockCallFunction
      .mockRejectedValueOnce(new ApiError('ranking_conflict', []))
      .mockResolvedValueOnce({ version: 9 });
    await renderFlow(reload);
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Bravo more' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Charlie more' }));

    expect(
      await screen.findByText(
        'We couldn’t reload your list to finish placing this book. Check your connection and try again.',
      ),
    ).toBeOnTheScreen();
    expect(mockCallFunction).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(mockCallFunction).toHaveBeenCalledTimes(2));
    expect(mockCallFunction).toHaveBeenLastCalledWith(
      'rank-insert',
      expect.objectContaining({ position: 3, expectedVersion: 8 }),
    );
  });

  it("on a 409, reloads right away, without waiting for the app's own refresh", async () => {
    // A mounted ranked list whose refresh never finishes (mockTables has no rows for it).
    const reload = jest.fn().mockResolvedValue(null);
    mockCallFunction.mockRejectedValueOnce(new ApiError('ranking_conflict', []));
    await renderFlow(reload);
    const stop = new QueryObserver(client, {
      queryKey: ['ranking', 'list', 'me'],
      queryFn: () => new Promise<never>(() => {}),
      initialData: LIST,
      staleTime: Infinity,
    }).subscribe(() => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Bravo more' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Charlie more' }));
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    stop();
  });

  it('on a 409, asks again about a book it has no answer for', async () => {
    // Two books were added above, so the middle is now a book we never compared.
    const reload = jest.fn().mockResolvedValue({
      ranked: [
        book('x', 'Xray', 0),
        book('y', 'Yankee', 1),
        book('a', 'Alpha', 2),
        book('b', 'Bravo', 3),
        book('c', 'Charlie', 4),
      ],
      version: 9,
    });
    mockCallFunction.mockRejectedValueOnce(new ApiError('ranking_conflict', []));
    await renderFlow(reload);
    await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Bravo more' }));
    await fireEvent.press(screen.getByRole('button', { name: 'I liked Charlie more' }));

    expect(
      await screen.findByText(
        'Your list changed on another device. We kept the answers that still apply.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'I liked Alpha more' })).toBeOnTheScreen();
    expect(mockCallFunction).toHaveBeenCalledTimes(1);
  });

  describe('with motion on', () => {
    beforeEach(() => {
      mockReducedMotion = false;
      mockHaptics.select.mockClear();
      jest.useFakeTimers();
    });
    afterEach(() => {
      mockReducedMotion = true;
      jest.useRealTimers();
    });

    it('settles the pick before the next pair, and ignores taps meanwhile', async () => {
      await renderFlow();
      await fireEvent.press(screen.getByRole('button', { name: 'Loved it' }));
      const pick = screen.getByRole('button', { name: 'I liked The New Book more' });
      await fireEvent.press(pick);
      await fireEvent.press(pick);
      await fireEvent.press(screen.getByRole('button', { name: 'I liked Bravo more' }));
      expect(mockHaptics.select).toHaveBeenCalledTimes(2); // the bucket, then one pick
      // Still on the first pair while the pick settles.
      expect(screen.getByRole('button', { name: 'I liked Bravo more' })).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(500);
      });
      // One answer (better than Bravo): now asked about Alpha.
      expect(screen.getByRole('button', { name: 'I liked Alpha more' })).toBeOnTheScreen();
      expect(mockCallFunction).not.toHaveBeenCalled();
    });
  });
});
