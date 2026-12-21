// Which scanned barcodes are book ISBNs. A book's EAN-13 starts 978 or 979 ("Bookland"); other
// EAN-13s (a price label, a magazine) aren't books.
import { isValidIsbn13 } from '@shared/books/isbn';

export function isbnFromBarcode(data: string): string | null {
  const digits = data.trim();
  return /^97[89]\d{10}$/.test(digits) && isValidIsbn13(digits) ? digits : null;
}
