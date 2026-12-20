// POST /functions/v1/book-resolve
// Body: { ref: { source: 'openlibrary' | 'google' | 'isbn', id } }. Returns { workId }.
// Adds the book to the shared catalog (or refreshes it) and returns our work id.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { resolveBook } from '../_shared/books/catalog.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { bookResolveSchema } from '../_shared/schemas/books.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req) =>
    handle(async () => {
      requirePost(req);
      const { ref } = await parseBody(req, bookResolveSchema);
      return json({ workId: await resolveBook(ref) });
    })),
};
