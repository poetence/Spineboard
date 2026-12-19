// Small text helpers for provider data. Values are clipped to the database CHECK limits so a
// long upstream field never makes an upsert fail.

export function clip(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  return trimmed.length > max ? trimmed.slice(0, max).trimEnd() : trimmed;
}

// Open Library text fields are either a string or { type: '/type/text', value }.
export function olText(value: unknown): string | null {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null && 'value' in value) {
    const inner = (value as { value: unknown }).value;
    return typeof inner === 'string' ? inner : null;
  }
  return null;
}

// Open Library descriptions often end with a source line, reference links or an
// "Also contained in" block. Keep the prose and drop the wiki markup.
export function cleanDescription(raw: string | null): string | null {
  if (!raw) return null;
  let text = raw.replace(/\r\n/g, '\n');
  const rule = text.search(/\n-{3,}\s*\n/);
  if (rule >= 0) text = text.slice(0, rule);
  text = text
    .replace(/^\s*\[\d+\]:\s*\S+\s*$/gm, '') // reference definitions: [1]: https://…
    .replace(/\[([^\]]+)\]\[\d+\]/g, '$1') // reference links: [text][1]
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1') // inline links: [text](https://…)
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1$2') // *italic* (first: bold text can contain italics)
    .replace(/\*\*([^*\n]+)\*\*/g, '$1') // **bold**
    .replace(/^[ \t]*>[ \t]?/gm, '') // > blockquote markers
    .replace(/\(\s*\)/g, '') // empty parentheses left behind
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > 0 ? text : null;
}

// First four-digit year in a free-form date ("2020", "Sep 15, 2020", "2020-09-15").
export function parseYear(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value !== 'string') return null;
  const match = value.match(/\b(\d{4})\b/);
  if (!match) return null;
  const year = Number(match[1]);
  return year >= 1000 && year <= 2100 ? year : null;
}

export function positiveIntOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 100000
    ? value
    : null;
}
