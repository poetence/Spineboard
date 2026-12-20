// POST /functions/v1/report
// Body: { targetType: 'profile' | 'read', targetId, reason, details? }. Files a report for the
// owner to triage (private.open_reports). Returns { reportId }; reporting the same thing again
// while the first report is open returns the first one.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { reportSchema } from '../_shared/schemas/social.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { targetType, targetId, reason, details } = await parseBody(req, reportSchema);
      const [row] = await asWriter(
        ctx.jwtClaims!,
        (tx) =>
          tx`select api.file_report(${targetType}::public.report_target, ${targetId}::uuid,
               ${reason}::public.report_reason, ${details ?? null}) as id`,
      );
      return json({ reportId: row.id });
    })),
};
