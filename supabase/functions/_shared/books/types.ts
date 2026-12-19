// Book data shapes shared by the Edge Functions, the database payload and the app.
// Pure types: no runtime-specific imports.

export type ExternalSource = 'openlibrary' | 'google' | 'isbn';

// What the app sends to book-resolve to turn a search result into one of our works.
export type ResolveRef =
  | { source: 'openlibrary'; id: string } // an Open Library work key, e.g. "OL20893680W"
  | { source: 'google'; id: string } // a Google Books volume id
  | { source: 'isbn'; id: string }; // an ISBN-13

export type BookCover =
  | { kind: 'openlibrary'; id: string } // rendered from covers.openlibrary.org
  | { kind: 'url'; url: string } // a provider thumbnail, shown in search only, never stored
  | null;

export type SearchResult = {
  // Set when the book is already in our catalog: open it directly.
  workId: string | null;
  // Set when it isn't yet: book-resolve turns this into a workId.
  ref: ResolveRef | null;
  title: string;
  subtitle: string | null;
  authors: string[];
  year: number | null;
  cover: BookCover;
};

export type BookSearchResponse = { results: SearchResult[]; partial: boolean };
export type BookResolveResponse = { workId: string };

// ---------------------------------------------------------------------------------------------
// The payload private.upsert_book(jsonb) accepts (see the catalog_upsert migration).

export type ExternalId = { source: ExternalSource; value: string };

export type EditionFormat = 'hardcover' | 'paperback' | 'ebook' | 'audiobook' | 'other';

export type AuthorPayload = {
  name: string;
  bio: string | null;
  photo_cover_id: string | null;
  role: 'author' | 'translator' | 'editor' | 'illustrator' | 'narrator';
  external_ids: ExternalId[];
};

export type EditionPayload = {
  title: string | null;
  isbn_13: string | null;
  isbn_10: string | null;
  publisher: string | null;
  published_date: string | null;
  page_count: number | null;
  format: EditionFormat | null;
  language: string | null;
  cover_id: string | null;
  external_ids: ExternalId[];
};

export type BookPayload = {
  // primary: Open Library, whose values overwrite ours. gapfill: Google, which only fills gaps.
  authority: 'primary' | 'gapfill';
  // Allow matching an existing work by normalized title + primary author when no id matches.
  allow_fuzzy: boolean;
  work: {
    title: string;
    subtitle: string | null;
    description: string | null;
    first_published_year: number | null;
    default_cover_id: string | null;
    external_ids: ExternalId[];
  };
  authors: AuthorPayload[];
  editions: EditionPayload[];
};
