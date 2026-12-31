// Search when the connection drops: a retry when there's nothing to show, and results already on
// screen stay there when a background refresh fails.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';
import Search from '@/app/(app)/(tabs)/search';
import { ApiError } from '@/lib/api';

const mockSearch = jest.fn();
jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, callFunction: () => mockSearch() };
});
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
// People search reads through the same mock as book search.
jest.mock('@/lib/supabase', () => {
  const query: Record<string, unknown> = {
    then: (resolve: (r: unknown) => void, reject: (e: unknown) => void) =>
      mockSearch().then((data: unknown) => resolve({ data, error: null }), reject),
  };
  const chain = new Proxy(query, {
    get: (target, name) => (name === 'then' ? target.then : () => chain),
  }) as unknown;
  return { supabase: chain };
});
jest.mock('@/features/ranking/queries', () => ({
  useMyRankedBooks: () => ({ data: [{ workId: 'w1', overallRank: 14 }] }),
}));
jest.mock('@/features/auth/auth-provider', () => ({ useUserId: () => 'me' }));
let mockMode = 'books';
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ mode: mockMode, q: 'dune' }),
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const PERSON = {
  id: 'p1',
  username: 'dune_reader',
  display_name: 'Dune Reader',
  avatar_path: null,
  is_private: false,
};
const BOOKS = {
  results: [
    {
      workId: 'w1',
      ref: null,
      title: 'Dune',
      authors: ['Frank Herbert'],
      year: 1965,
      cover: null,
    },
  ],
  partial: false,
};

let client: QueryClient;
beforeEach(() => {
  mockSearch.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
});
afterEach(() => client.clear());

describe.each([
  ['books', BOOKS, /Dune/],
  ['people', [PERSON], /Dune Reader/],
])('searching %s', (mode, data, shown) => {
  beforeEach(() => {
    mockMode = mode;
  });
  const renderSearch = () =>
    render(
      <QueryClientProvider client={client}>
        <Search />
      </QueryClientProvider>,
    );

  it('offers Try again when it fails, and then shows the results', async () => {
    mockSearch.mockRejectedValueOnce(new ApiError('network')).mockResolvedValue(data);
    await renderSearch();
    await fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect((await screen.findAllByText(shown)).length).toBeGreaterThan(0);
  });

  it('keeps the results when a background refresh fails', async () => {
    mockSearch.mockResolvedValueOnce(data).mockRejectedValue(new ApiError('network'));
    await renderSearch();
    await screen.findAllByText(shown);
    await act(async () => {
      await client.refetchQueries();
      // TanStack Query notifies the screen on a timer.
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(mockSearch).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getAllByText(shown).length).toBeGreaterThan(0);
  });
});
it('says where a result stands on your list', async () => {
  mockMode = 'books';
  mockSearch.mockResolvedValue({
    ...BOOKS,
    results: [...BOOKS.results, { ...BOOKS.results[0], workId: 'w2', title: 'Dune Messiah' }],
  });
  await render(
    <QueryClientProvider client={client}>
      <Search />
    </QueryClientProvider>,
  );
  expect(
    await screen.findByRole('button', { name: 'Dune, by Frank Herbert, Your #14' }),
  ).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Dune Messiah, by Frank Herbert' })).toBeOnTheScreen();
});

it('knows a new book once you have opened it', async () => {
  mockMode = 'books';
  const ref = { source: 'openlibrary', id: 'OL1W' };
  mockSearch
    .mockResolvedValueOnce({ ...BOOKS, results: [{ ...BOOKS.results[0], workId: null, ref }] })
    .mockResolvedValue({ workId: 'w1' });
  await render(
    <QueryClientProvider client={client}>
      <Search />
    </QueryClientProvider>,
  );
  await fireEvent.press(await screen.findByRole('button', { name: 'Dune, by Frank Herbert' }));
  expect(
    await screen.findByRole('button', { name: 'Dune, by Frank Herbert, Your #14' }),
  ).toBeOnTheScreen();
});
