// POST /functions/v1/import
// Importing a library from a Goodreads or StoryGraph export (docs/PLAN.md M7). The app reads
// the CSV and drives the import in steps, so it survives closing the app and never runs into
// a function's time limit:
//   { action: 'start', source, total }      → { importId }; cancels a running import
//   { action: 'add', importId, rows }       → { added }; up to IMPORT_BATCH rows per request
//   { action: 'process', importId }         → ImportProgress; works through waiting rows for
//                                             up to ~20 s, finds each book and applies it
//   { action: 'cancel', importId }          → ImportProgress
// Applying never overwrites what you logged and writes no feed events (see the migration).
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { findWorkFor } from '../_shared/books/find.ts';
import { asWriter, type JSONValue, type WriterTx } from '../_shared/db.ts';
import {
  AppError,
  fromDatabaseError,
  handle,
  json,
  parseBody,
  requirePost,
} from '../_shared/http.ts';
import {
  IMPORT_ITEM_STATUSES,
  type ImportItemStatus,
  type ImportProgress,
  importSchema,
} from '../_shared/schemas/import.ts';

const BUDGET_MS = 20_000;
const MAX_ROWS_PER_CALL = 40;

type Claims = Record<string, unknown>;

async function progress(tx: WriterTx, importId: string, paused: boolean): Promise<ImportProgress> {
  const [imp] = await tx<{ status: ImportProgress['status']; total: number }[]>`
    select status, total from public.imports where id = ${importId}`;
  if (!imp) throw new AppError('import_not_found');
  const rows = await tx<{ status: ImportItemStatus; n: number }[]>`
    select status, count(*)::integer as n from public.import_items
    where import_id = ${importId} group by status`;
  const counts = Object.fromEntries(IMPORT_ITEM_STATUSES.map((s) => [s, 0])) as Record<
    ImportItemStatus,
    number
  >;
  for (const r of rows) counts[r.status] = r.n;
  return { status: imp.status, total: imp.total, counts, paused };
}

// The import was cancelled or replaced meanwhile (on another device, or by a new start).
function importGone(err: unknown): boolean {
  const code = fromDatabaseError(err)?.code;
  return code === 'import_finished' || code === 'import_not_found';
}

// Settles a row; false when the import is gone, which ends this run quietly (the progress
// returned then says it was cancelled).
async function settle(claims: Claims, write: (tx: WriterTx) => Promise<unknown>): Promise<boolean> {
  try {
    await asWriter(claims, write);
    return true;
  } catch (err) {
    if (importGone(err)) return false;
    throw err;
  }
}

async function processRows(claims: Claims, importId: string): Promise<ImportProgress> {
  const started = Date.now();
  let paused = false;
  for (let n = 0; n < MAX_ROWS_PER_CALL && Date.now() - started < BUDGET_MS; n++) {
    // Rows a book source failed on wait until every other row has had as many tries.
    const [row] = await asWriter(
      claims,
      (tx) =>
        tx<{ position: number; title: string; author: string | null; isbn13: string | null }[]>`
        select i.position, i.title, i.author, i.isbn13
        from public.import_items i join public.imports imp on imp.id = i.import_id
        where i.import_id = ${importId} and i.status = 'pending' and imp.status = 'running'
        order by i.attempts, i.position limit 1`,
    );
    if (!row) break;

    let workId: string | null;
    try {
      workId = await findWorkFor(row);
    } catch (err) {
      if (err instanceof AppError && err.code === 'upstream_unavailable') {
        // To the back of the queue (failed on the third time), and a pause so a source that's
        // down can recover. One bad row can't hold up the rest.
        if (
          !(await settle(claims, (tx) => tx`select api.import_defer(${importId}, ${row.position})`))
        ) break;
        paused = true;
        break;
      }
      console.error('import: finding a book failed', err);
      if (
        !(await settle(claims, (tx) => tx`select api.import_fail(${importId}, ${row.position})`))
      ) break;
      continue;
    }

    try {
      await asWriter(
        claims,
        (tx) => tx`select api.import_apply(${importId}, ${row.position}, ${workId}::uuid)`,
      );
    } catch (err) {
      if (importGone(err)) break;
      console.error('import: applying a row failed', err);
      if (
        !(await settle(claims, (tx) => tx`select api.import_fail(${importId}, ${row.position})`))
      ) break;
    }
  }

  return await asWriter(claims, async (tx) => {
    const p = await progress(tx, importId, paused);
    const added = Object.values(p.counts).reduce((a, b) => a + b, 0);
    if (p.status === 'running' && !paused && p.counts.pending === 0 && added === p.total) {
      await tx`select api.import_finish(${importId}, false)`;
      return { ...p, status: 'done' as const };
    }
    return p;
  });
}

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const input = await parseBody(req, importSchema);
      const claims = ctx.jwtClaims!;

      switch (input.action) {
        case 'start': {
          const [imp] = await asWriter(claims, (tx) =>
            tx<{ id: string }[]>`
              select id from api.import_start(${input.source}::public.import_source, ${input.total})`);
          return json({ importId: imp.id });
        }
        case 'add': {
          const rows = input.rows.map(({ shelf, reads, ...row }) => ({
            ...row,
            payload: { shelf, reads },
          }));
          const [{ added }] = await asWriter(claims, (tx) =>
            tx<{ added: number }[]>`
              select api.import_add_items(${input.importId}, ${
              tx.json(rows as JSONValue)
            }) as added`);
          return json({ added });
        }
        case 'process':
          return json(await processRows(claims, input.importId));
        case 'cancel':
          return json(
            await asWriter(claims, async (tx) => {
              await tx`select api.import_finish(${input.importId}, true)`;
              return await progress(tx, input.importId, false);
            }),
          );
      }
    })),
};
