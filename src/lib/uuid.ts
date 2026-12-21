// Ids in routes come from URLs, so they can be anything. Postgres rejects a malformed uuid with
// an error, which the app would show as a failed load; queries treat it as "no such row" instead.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID.test(value);
}
