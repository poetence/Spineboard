// POST /functions/v1/book-search
// Body: { query }. Returns { results, partial } (types in _shared/books/types.ts).
// Signed-in users only, so the providers can't be used through us anonymously.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { searchBooks } from '../_shared/books/catalog.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { bookSearchSchema } from '../_shared/schemas/books.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req) =>
    handle(async () => {
      requirePost(req);
      const { query } = await parseBody(req, bookSearchSchema);
      return json(await searchBooks(query));
    })),
};
