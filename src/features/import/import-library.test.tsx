import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { ImportLibrary } from './import-library';

const mockCallFunction = jest.fn();
jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, callFunction: (...args: unknown[]) => mockCallFunction(...args) };
});
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
// Reads answer with the rows set per table (a table with none stays pending).
let mockTables: Record<string, unknown[]> = {};
jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: () => query,
        returns: () => query,
        then: (resolve: (r: { data: unknown; error: null; count?: number }) => void) => {
          const rows = mockTables[table];
          if (!rows) return;
          const data = table === 'imports' ? (rows[0] ?? null) : rows;
          resolve({ data, error: null, count: rows.length });
        },
      };
      return query;
    },
  },
}));
jest.mock('@/features/auth/auth-provider', () => ({ useUserId: () => 'me' }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: () =>
    Promise.resolve({ canceled: false, assets: [{ uri: 'file:///export.csv', size: 1000 }] }),
}));
let mockFile = '';
jest.mock('./read-file', () => ({ readPickedFile: () => Promise.resolve(mockFile) }));

const HEADER =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';

const counts = (over: Record<string, number>) => ({
  pending: 0,
  imported: 0,
  already_there: 0,
  not_found: 0,
  failed: 0,
  skipped: 0,
  ...over,
});

let client: QueryClient;
function renderImport() {
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ImportLibrary />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  mockCallFunction.mockReset();
  mockTables = { imports: [] };
});
afterEach(() => client.clear());

describe('ImportLibrary', () => {
  it('previews an export, sends it, processes it to the end and lists what it could not find', async () => {
    mockFile = [
      HEADER,
      '1,Dune,Frank Herbert,,,,,5,,,,,,,2024/01/01,,,,read,,,,1,0',
      '2,Emma,Jane Austen,,,,,0,,,,,,,,,,,to-read,,,,0,0',
      '3,Obscure Pamphlet,Anon Writer,,,,,0,,,,,,,,,,,to-read,,,,0,0',
    ].join('\n');
    let processCalls = 0;
    mockCallFunction.mockImplementation((_name: string, body: { action: string }) => {
      switch (body.action) {
        case 'start':
          return Promise.resolve({ importId: 'imp' });
        case 'add':
          return Promise.resolve({ added: 3 });
        default:
          return Promise.resolve(
            processCalls++ === 0
              ? {
                  status: 'running',
                  total: 3,
                  counts: counts({ pending: 2, imported: 1 }),
                  paused: false,
                }
              : {
                  status: 'done',
                  total: 3,
                  counts: counts({ imported: 2, not_found: 1 }),
                  paused: false,
                },
          );
      }
    });
    mockTables.import_items = [
      { position: 2, title: 'Obscure Pamphlet', author: 'Anon Writer', status: 'not_found' },
    ];

    await renderImport();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose export file' }));
    expect(await screen.findByText('Goodreads export')).toBeOnTheScreen();
    expect(screen.getByText('3 books')).toBeOnTheScreen();
    expect(
      screen.getByText('Read: 1 · Reading: 0 · Want to read: 2 · Didn’t finish: 0'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Import 3 books' }));
    expect(await screen.findByText('Import finished')).toBeOnTheScreen();
    expect(screen.getByText('2 books imported')).toBeOnTheScreen();
    expect(screen.getByText('1 we couldn’t find')).toBeOnTheScreen();

    expect(mockCallFunction).toHaveBeenCalledWith('import', {
      action: 'start',
      source: 'goodreads',
      total: 3,
    });
    const add = mockCallFunction.mock.calls.find(([, b]) => b.action === 'add');
    expect(add?.[1].rows).toHaveLength(3);
    expect(processCalls).toBe(2);

    expect(await screen.findByText('1 book we couldn’t find')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Search for Obscure Pamphlet' }));
    const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/search',
      params: { q: 'Obscure Pamphlet Anon Writer' },
    });
  });

  it('starts once on a double tap', async () => {
    mockFile = [HEADER, '1,Dune,Frank Herbert,,,,,5,,,,,,,2024/01/01,,,,read,,,,1,0'].join('\n');
    mockCallFunction.mockImplementation(() => new Promise(() => {}));
    await renderImport();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose export file' }));
    const start = await screen.findByRole('button', { name: 'Import 1 book' });
    const onClick = start.props.onClick as (event: unknown) => void;
    const event = { nativeEvent: {}, persist: () => {}, preventDefault: () => {} };
    await act(async () => {
      onClick(event);
      onClick(event);
    });
    expect(mockCallFunction).toHaveBeenCalledTimes(1);
  });

  it('says so when the file is not an export', async () => {
    mockFile = 'name,email\nx,y';
    await renderImport();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose export file' }));
    expect(
      await screen.findByText(
        'That doesn’t look like a Goodreads or StoryGraph export. Choose the CSV file the export gives you.',
      ),
    ).toBeOnTheScreen();
  });

  it('continues a running import that was fully sent', async () => {
    mockTables = {
      imports: [
        { id: 'old', source: 'storygraph', status: 'running', total: 2, created_at: '2026-12-01' },
      ],
      import_items: [{}, {}],
    };
    mockCallFunction.mockResolvedValue({
      status: 'done',
      total: 2,
      counts: counts({ imported: 2 }),
      paused: false,
    });
    await renderImport();
    expect(
      await screen.findByText('Your import from StoryGraph is part way through.'),
    ).toBeOnTheScreen();
    mockTables.import_items = [];
    await fireEvent.press(screen.getByRole('button', { name: 'Continue import' }));
    expect(await screen.findByText('Import finished')).toBeOnTheScreen();
    expect(mockCallFunction).toHaveBeenCalledWith('import', { action: 'process', importId: 'old' });
  });

  it('offers to stop an import that was only partly sent', async () => {
    mockTables = {
      imports: [
        { id: 'old', source: 'goodreads', status: 'running', total: 2, created_at: '2026-12-01' },
      ],
      import_items: [{}],
    };
    mockCallFunction.mockResolvedValue({
      status: 'cancelled',
      total: 2,
      counts: counts({ skipped: 1 }),
      paused: false,
    });
    await renderImport();
    expect(
      await screen.findByText(/Your last import from Goodreads stopped before every book was sent/),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Continue import' })).toBeNull();
    mockTables.import_items = [];
    await fireEvent.press(screen.getByRole('button', { name: 'Stop import' }));
    expect(await screen.findByText('Import stopped')).toBeOnTheScreen();
    expect(mockCallFunction).toHaveBeenCalledWith('import', { action: 'cancel', importId: 'old' });
  });
});
