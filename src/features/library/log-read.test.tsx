// The log sheet's edition: a new read starts with your copy, an existing one keeps its own, and a
// cover you chose never becomes the edition you read.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import LogReadScreen from '@/app/(app)/log-read';

const WORK = '00000000-0000-4000-8000-0000000d0001';
const READ = '00000000-0000-4000-8000-0000000a0001';
const PENGUIN = '00000000-0000-4000-8000-0000000de001';
const ORION = '00000000-0000-4000-8000-0000000de002';

const mockCallFunction = jest.fn();
jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, callFunction: (...args: unknown[]) => mockCallFunction(...args) };
});
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
// Rows a table answers with (the first, for maybeSingle); a table with none stays pending.
let mockTables: Record<string, unknown[]> = {};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      let single = false;
      const query: Record<string, unknown> = {
        then: (resolve: (r: { data: unknown; error: null }) => void) => {
          const rows = mockTables[table];
          if (rows) resolve({ data: single ? (rows[0] ?? null) : rows, error: null });
        },
      };
      for (const name of ['select', 'eq', 'neq', 'not', 'or', 'in', 'order', 'limit', 'returns']) {
        query[name] = () => query;
      }
      query.maybeSingle = () => {
        single = true;
        return query;
      };
      return query;
    },
  },
}));
jest.mock('@/features/auth/auth-provider', () => ({ useUserId: () => 'me' }));
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));

const edition = (id: string, publisher: string, cover: string) => ({
  id,
  work_id: WORK,
  title: 'Dune',
  publisher,
  published_date: '2022',
  page_count: 600,
  format: 'paperback',
  language: 'eng',
  cover_id: cover,
});

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

async function renderSheet() {
  await render(
    <QueryClientProvider client={client}>
      <LogReadScreen />
    </QueryClientProvider>,
  );
  await screen.findByText('Dune');
}

async function savedInput(button: string) {
  await fireEvent.press(await screen.findByRole('button', { name: button }));
  await waitFor(() => expect(mockCallFunction).toHaveBeenCalled());
  const [name, input] = mockCallFunction.mock.calls[0] as [string, { editionId: string | null }];
  expect(name).toBe('log-read');
  return input;
}

beforeEach(() => {
  mockCallFunction.mockReset();
  mockCallFunction.mockResolvedValue({ read: {} });
  mockParams = { workId: WORK };
  mockTables = {
    works: [
      {
        id: WORK,
        title: 'Dune',
        subtitle: null,
        description: null,
        first_published_year: 1965,
        default_cover_id: 'default',
        work_authors: [],
        editions: [{ count: 2 }],
      },
    ],
    editions: [edition(PENGUIN, 'Penguin', 'penguin'), edition(ORION, 'Orion', 'orion')],
    reads: [],
    // Owns the Penguin copy, shows the Orion cover.
    shelf_entries: [
      {
        user_id: 'me',
        work_id: WORK,
        status: 'read',
        edition_id: PENGUIN,
        cover_edition_id: ORION,
        cover_default: false,
      },
    ],
  };
});
afterEach(() => client.clear());

describe("the log sheet's edition", () => {
  it('starts a new read with your copy, not the cover you chose', async () => {
    await renderSheet();
    expect((await savedInput('Log it')).editionId).toBe(PENGUIN);
  });

  it('keeps an old read without an edition as it was', async () => {
    mockParams = { workId: WORK, readId: READ };
    mockTables.reads = [
      {
        id: READ,
        user_id: 'me',
        work_id: WORK,
        edition_id: null,
        status: 'finished',
        started_on: null,
        finished_on: '2024-01-01',
        rating: 4,
        review: null,
        has_spoilers: false,
        is_reread: false,
      },
    ];
    await renderSheet();
    expect((await savedInput('Save')).editionId).toBeNull();
  });

  it.each(['Reading', 'Finished'])('fills the row with the dates when %s', async (status) => {
    await renderSheet();
    await fireEvent.press(screen.getByRole('radio', { name: status }));
    const field = screen.getByRole('button', { name: /^Started: / }).parent!;
    expect(field).toHaveStyle({ flexGrow: 1 });
  });

  it('refreshes the ranked list, whose cover a read can change', async () => {
    const invalidate = jest.spyOn(client, 'invalidateQueries');
    await renderSheet();
    await savedInput('Log it');
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ranking'] }));
    invalidate.mockRestore();
  });
});
