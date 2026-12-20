// People search input → a safe PostgREST ilike pattern. Only letters, digits, spaces and
// underscores survive (no commas or parentheses, which would break the `or` filter), and `_`
// is escaped so it matches literally. Returns null when there's nothing worth searching.
export function peopleQuery(input: string): string | null {
  const cleaned = input
    .normalize('NFKC')
    .replace(/^@/, '')
    .replace(/[^\p{L}\p{N} _]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  if (cleaned.length < 2) return null;
  return cleaned.replace(/_/g, '\\_').replace(/ /g, '*');
}
