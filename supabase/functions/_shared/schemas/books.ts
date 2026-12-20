// Book search and resolve input schemas, shared by the Edge Functions (authoritative) and the
// app (types and UX only).
import { z } from 'zod';

import { GOOGLE_VOLUME_ID, OL_WORK_KEY } from '../books/ids.ts';
import { normalizeIsbn } from '../books/isbn.ts';

export const SEARCH_QUERY_MIN = 2;
export const SEARCH_QUERY_MAX = 200;

export const bookSearchSchema = z.strictObject({
  query: z.string().trim().min(SEARCH_QUERY_MIN).max(SEARCH_QUERY_MAX),
});

const isbnSchema = z.string().max(20).transform((value, ctx) => {
  const isbn = normalizeIsbn(value);
  if (!isbn) {
    ctx.addIssue({ code: 'custom', message: 'invalid ISBN' });
    return z.NEVER;
  }
  return isbn;
});

export const resolveRefSchema = z.discriminatedUnion('source', [
  z.strictObject({ source: z.literal('openlibrary'), id: z.string().regex(OL_WORK_KEY) }),
  z.strictObject({ source: z.literal('google'), id: z.string().regex(GOOGLE_VOLUME_ID) }),
  z.strictObject({ source: z.literal('isbn'), id: isbnSchema }),
]);

export const bookResolveSchema = z.strictObject({ ref: resolveRefSchema });

export type BookSearchInput = z.input<typeof bookSearchSchema>;
export type BookResolveInput = z.input<typeof bookResolveSchema>;
