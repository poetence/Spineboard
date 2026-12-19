// POST /functions/v1/log-read
// Body: a read (see _shared/schemas/library.ts); include readId to edit one. Returns { read }.
// Logging a new read, or changing a read's status, also moves the book's shelf.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { logReadSchema } from '../_shared/schemas/library.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const r = await parseBody(req, logReadSchema);
      const [read] = await asWriter(ctx.jwtClaims!, (tx) =>
        tx`select * from api.log_read(
          ${r.readId ?? null}::uuid,
          ${r.workId}::uuid,
          ${r.editionId ?? null}::uuid,
          ${r.status}::public.read_status,
          ${r.startedOn ?? null}::date,
          ${r.finishedOn ?? null}::date,
          ${r.rating ?? null}::numeric,
          ${r.review ?? null}::text,
          ${r.hasSpoilers ?? false}::boolean,
          ${r.isReread ?? false}::boolean
        )`);
      return json({ read });
    })),
};
