// The book page's cover choice: the cover your library shows, choosing another edition's, and
// going back to the default.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';
import BookDetail from '@/app/(app)/book/[id]';

const WORK = '00000000-0000-0000-0000-0000000d0001';
const PENGUIN = '00000000-0000-0000-0000-0000000de001';
const VINTAGE = '00000000-0000-0000-0000-0000000de003';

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
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: '00000000-0000-0000-0000-0000000d0001' }),
}));

const edition = (id: string, publisher: string, cover: string | null) => ({
  id,
  work_id: WORK,
  title: 'White Nights',
  isbn_13: null,
  isbn_10: null,
  publisher,
  published_date: '2008',
  page_count: 96,
  format: 'paperback',
  language: 'eng',
  cover_id: cover,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
});

const shelf = (editionId: string | null, cover: string) => ({
  user_id: 'me',
  work_id: WORK,
  status: 'read',
  edition_id: null,
  cover_edition_id: editionId,
  cover_default: false,
  created_at: '2026-01-01',
  updated_at: '2026-01-01',
  cover,
});

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

async function renderPage() {
  await render(
    <QueryClientProvider client={client}>
      <BookDetail />
    </QueryClientProvider>,
  );
  await screen.findByRole('header', { name: 'White Nights' });
}

// The hero cover (the first cover image on the page).
function heroCover(): string {
  const match = JSON.stringify(screen.toJSON()).match(/covers\.openlibrary\.org\/b\/id\/([^-]+)-/);
  return match?.[1] ?? '';
}

beforeEach(() => {
  mockCallFunction.mockReset();
  mockCallFunction.mockResolvedValue({ shelf: shelf(null, 'default') });
  mockTables = {
    works: [
      {
        id: WORK,
        title: 'White Nights',
        subtitle: null,
        description: null,
        first_published_year: 1848,
        default_cover_id: 'default',
        work_authors: [],
        editions: [{ count: 2 }],
      },
    ],
    editions: [
      edition(PENGUIN, 'Penguin Classics', 'penguin'),
      edition(VINTAGE, 'Vintage', 'vintage'),
    ],
  };
});
afterEach(() => client.clear());

describe('choosing a cover on the book page', () => {
  it('shows the cover you chose, and goes back to the default', async () => {
    mockTables.shelf_entries = [shelf(PENGUIN, 'penguin')];
    await renderPage();
    expect(await screen.findByText('Your cover')).toBeOnTheScreen();
    expect(heroCover()).toBe('penguin');
    await fireEvent.press(screen.getByRole('button', { name: 'Use the default cover' }));
    expect(mockCallFunction).toHaveBeenCalledWith('set-cover', { workId: WORK, editionId: null });
  });

  it("uses the cover of the edition you're looking at", async () => {
    mockTables.shelf_entries = [shelf(PENGUIN, 'penguin')];
    await renderPage();
    await fireEvent.press(screen.getByRole('button', { name: /Choose an edition/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /Vintage/ }));
    expect(heroCover()).toBe('vintage');
    await fireEvent.press(screen.getByRole('button', { name: 'Use this cover' }));
    expect(mockCallFunction).toHaveBeenCalledWith('set-cover', {
      workId: WORK,
      editionId: VINTAGE,
    });
  });

  it('says the cover you chose is yours when you look at its edition', async () => {
    mockTables.shelf_entries = [shelf(PENGUIN, 'penguin')];
    await renderPage();
    await fireEvent.press(screen.getByRole('button', { name: /Choose an edition/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /Penguin Classics/ }));
    expect(screen.getByText('Your library shows this cover.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  });

  it('asks you to shelve the book first', async () => {
    mockTables.shelf_entries = [];
    await renderPage();
    expect(heroCover()).toBe('default');
    await fireEvent.press(screen.getByRole('button', { name: /Choose an edition/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /Penguin Classics/ }));
    expect(screen.getByText('Add this book to a shelf to use this cover.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  });

  it("doesn't say the book is unshelved while its shelf is unknown", async () => {
    // No shelf_entries rows: the query stays pending.
    await renderPage();
    await fireEvent.press(screen.getByRole('button', { name: /Choose an edition/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /Penguin Classics/ }));
    expect(screen.getByText('Selected edition')).toBeOnTheScreen();
    expect(screen.queryByText('Add this book to a shelf to use this cover.')).toBeNull();
  });

  it('never says your library shows an edition without a cover', async () => {
    mockTables.editions = [edition(PENGUIN, 'Penguin Classics', null)];
    mockTables.shelf_entries = [{ ...shelf(null, 'default'), edition_id: PENGUIN }];
    await renderPage();
    await fireEvent.press(screen.getByRole('button', { name: /Choose an edition/ }));
    await fireEvent.press(screen.getByRole('radio', { name: /Penguin Classics/ }));
    expect(screen.getByText('Selected edition')).toBeOnTheScreen();
    expect(screen.queryByText('Your library shows this cover.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use this cover' })).toBeNull();
  });
});
