// Direct Postgres access for user-scoped writes (docs/PLAN.md §2.4).
//
// Each call runs in its own transaction that sets the caller's verified JWT claims and switches
// to the `app_writer` role, so RLS write policies (`to app_writer ... auth.uid()`) apply. The
// settings are transaction-local, so nothing leaks to the next request on a pooled connection.
import postgres from 'postgres';

let sql: postgres.Sql | null = null;

function client(): postgres.Sql {
  if (!sql) {
    const url = Deno.env.get('SUPABASE_DB_URL');
    if (!url) throw new Error('SUPABASE_DB_URL is not set');
    // prepare: false keeps us compatible with the transaction-mode pooler.
    sql = postgres(url, { prepare: false, max: 3, idle_timeout: 20 });
  }
  return sql;
}

export type WriterTx = postgres.TransactionSql;
export type JSONValue = postgres.JSONValue;

export async function asWriter<T>(
  claims: Record<string, unknown>,
  fn: (tx: WriterTx) => Promise<T>,
): Promise<T> {
  if (typeof claims.sub !== 'string' || claims.sub.length === 0) {
    throw new Error('asWriter needs verified claims with a subject');
  }
  const result = await client().begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify(claims)}, true)`;
    await tx`set local role app_writer`;
    return await fn(tx);
  });
  return result as T;
}

// The shared book catalog, as the database owner: catalog reads and private.upsert_book only.
// The catalog is public data that no user owns, so there are no claims to set. Never use this
// for user data; user writes go through asWriter.
export type CatalogTx = postgres.TransactionSql;

export async function asCatalog<T>(fn: (tx: CatalogTx) => Promise<T>): Promise<T> {
  const result = await client().begin(fn);
  return result as T;
}
