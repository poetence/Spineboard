// ISBN utilities. Every ISBN we store is normalized to ISBN-13 with a valid checksum, so the
// same book typed as ISBN-10, with hyphens or with spaces, always hits the same edition row.
// Pure TypeScript: used by Edge Functions and by the app (search input).

function digitsOnly(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

export function isValidIsbn10(isbn: string): boolean {
  if (!/^[0-9]{9}[0-9X]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = isbn[i];
    const value = ch === 'X' ? 10 : Number(ch);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

export function isValidIsbn13(isbn: string): boolean {
  if (!/^97[89][0-9]{10}$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 13; i++) sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
  return sum % 10 === 0;
}

function isbn13CheckDigit(first12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10);
}

export function isbn10To13(isbn10: string): string {
  const first12 = `978${isbn10.slice(0, 9)}`;
  return first12 + isbn13CheckDigit(first12);
}

// Only 978-prefixed ISBN-13s have an ISBN-10 form.
export function isbn13To10(isbn13: string): string | null {
  if (!isbn13.startsWith('978')) return null;
  const core = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const check = (11 - (sum % 11)) % 11;
  return core + (check === 10 ? 'X' : String(check));
}

// Returns the ISBN-13 for any valid ISBN-10 or ISBN-13 input, or null.
export function normalizeIsbn(input: string): string | null {
  const isbn = digitsOnly(input);
  if (isbn.length === 13) return isValidIsbn13(isbn) ? isbn : null;
  if (isbn.length === 10) return isValidIsbn10(isbn) ? isbn10To13(isbn) : null;
  return null;
}

// True when a search query looks like someone typed or pasted an ISBN.
export function looksLikeIsbn(query: string): boolean {
  return /^[0-9][0-9\s-]{8,16}[0-9Xx]$/.test(query.trim()) && normalizeIsbn(query) !== null;
}
