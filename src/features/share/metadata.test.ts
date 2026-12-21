import '@/i18n';

import { excerpt, personBookMetadata, profileMetadata } from './metadata';

jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));

const ada = {
  username: 'ada',
  display_name: 'Ada Quill',
  bio: 'Mazes and moths.',
  is_private: false,
};
const book = { title: 'Piranesi', author: 'Susanna Clarke', coverId: '123' };

describe('share metadata', () => {
  it('previews a profile with its bio', () => {
    const meta = profileMetadata(ada, 'https://x.test/u/ada');
    expect(meta.title).toBe('Ada Quill (@ada) on Spineboard');
    expect(meta.description).toBe('Mazes and moths.');
    expect(meta.openGraph?.url).toBe('https://x.test/u/ada');
  });

  it('names a private or nameless account without its bio', () => {
    const meta = profileMetadata({ ...ada, display_name: null, is_private: true }, null);
    expect(meta.title).toBe('@ada on Spineboard');
    expect(meta.description).not.toContain('moths');
  });

  it('marks unknown profiles and books noindex', () => {
    expect(profileMetadata(null, null).robots).toEqual({ index: false });
    expect(personBookMetadata(ada, null, null, null).robots).toEqual({ index: false });
  });

  it('previews a ranked book with its cover, rank, score and review', () => {
    const meta = personBookMetadata(
      ada,
      book,
      { rank: 1, score: 9.6, bucket: 'loved', rating: 4.5, review: 'A house of tides.' },
      null,
    );
    expect(meta.title).toBe('Ada Quill on Piranesi');
    expect(meta.description).toBe(
      'by Susanna Clarke · #1 · 9.6 · Loved it · 4.5 stars. “A house of tides.”',
    );
    expect(meta.openGraph?.images).toEqual([
      {
        url: 'https://covers.openlibrary.org/b/id/123-L.jpg?default=false',
        alt: 'Cover of Piranesi by Susanna Clarke',
      },
    ]);
  });

  it('shows only the book when the take is hidden (private account)', () => {
    const meta = personBookMetadata(ada, { ...book, coverId: null }, null, null);
    expect(meta.description).toBe('by Susanna Clarke');
    expect(meta.openGraph?.images).toBeUndefined();
  });

  it('cuts long text at a word boundary', () => {
    expect(excerpt('alpha beta gamma delta', 18)).toBe('alpha beta gamma…');
    expect(excerpt('  short\n text ')).toBe('short text');
  });
});

describe('share metadata lookups', () => {
  const { fetchPerson, fetchPersonBook } =
    jest.requireActual<typeof import('./metadata')>('./metadata');
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('finds people whatever the case of the link', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ id: 'a', ...ada }],
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    await expect(fetchPerson('Ada')).resolves.toMatchObject({ username: 'ada' });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('username=eq.ada&');
  });

  it('treats a failed or timed-out lookup as not found, so the page still renders', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('network down')) as typeof fetch;
    await expect(fetchPerson('ada')).resolves.toBeNull();
    await expect(fetchPersonBook('ada', '00000000-0000-0000-0000-000000000001')).resolves.toEqual({
      person: null,
      book: null,
      take: null,
    });
  });

  it("previews a person's book with the cover they chose", async () => {
    const respond = (body: unknown) => ({ ok: true, json: async () => body });
    global.fetch = jest.fn(async (url: string) => {
      if (url.includes('/profiles?')) return respond([{ id: 'a', ...ada }]);
      if (url.includes('/works?')) {
        return respond([{ title: 'White Nights', default_cover_id: 'default', work_authors: [] }]);
      }
      if (url.includes('/shelf_entries?')) return respond([{ cover: 'penguin' }]);
      return respond([]);
    }) as unknown as typeof fetch;
    const { book } = await fetchPersonBook('ada', '00000000-0000-0000-0000-000000000001');
    expect(book?.coverId).toBe('penguin');
  });

  it('ignores a response that is not a list', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: 'odd' }),
    }) as unknown as typeof fetch;
    await expect(fetchPerson('ada')).resolves.toBeNull();
  });
});
