// POST /functions/v1/set-shelf
// Body: { workId, status: 'want_to_read' | 'reading' | 'read' | 'dnf' | null, editionId? }.
// Returns { shelf } (null when the book was taken off the shelves).
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { setShelfSchema } from '../_shared/schemas/library.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { workId, status, editionId } = await parseBody(req, setShelfSchema);
      const [row] = await asWriter(
        ctx.jwtClaims!,
        (tx) =>
          tx`select (api.set_shelf(${workId}, ${status}::public.shelf_status, ${
            editionId ?? null
          })).*`,
      );
      return json({ shelf: row?.user_id ? row : null });
    })),
};
