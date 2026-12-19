import { assertEquals } from '@std/assert';
import {
  isbn10To13,
  isbn13To10,
  isValidIsbn10,
  isValidIsbn13,
  looksLikeIsbn,
  normalizeIsbn,
} from '../_shared/books/isbn.ts';

Deno.test('ISBN-13 checksums', () => {
  assertEquals(isValidIsbn13('9781526622440'), true);
  assertEquals(isValidIsbn13('9781526622441'), false);
  assertEquals(isValidIsbn13('9791032305690'), true); // 979 prefix
  assertEquals(isValidIsbn13('1234567890123'), false); // not a 978/979 prefix
});

Deno.test('ISBN-10 checksums, including X', () => {
  assertEquals(isValidIsbn10('1526622416'), true);
  assertEquals(isValidIsbn10('080442957X'), true);
  assertEquals(isValidIsbn10('0804429570'), false);
  assertEquals(isValidIsbn10('08044X957X'), false);
});

Deno.test('ISBN-10 → 13 and back', () => {
  assertEquals(isbn10To13('1526622416'), '9781526622419');
  assertEquals(isbn10To13('080442957X'), '9780804429573');
  assertEquals(isbn13To10('9780804429573'), '080442957X');
  assertEquals(isbn13To10('9791032305690'), null);
});

Deno.test('normalizeIsbn accepts any valid form and rejects the rest', () => {
  assertEquals(normalizeIsbn('978-1-5266-2244-0'), '9781526622440');
  assertEquals(normalizeIsbn(' 1 5266 2241 6 '), '9781526622419');
  assertEquals(normalizeIsbn('080442957x'), '9780804429573');
  assertEquals(normalizeIsbn('9781526622441'), null);
  assertEquals(normalizeIsbn('12345'), null);
  assertEquals(normalizeIsbn(''), null);
});

Deno.test('looksLikeIsbn tells ISBN queries from text and years', () => {
  assertEquals(looksLikeIsbn('9781526622440'), true);
  assertEquals(looksLikeIsbn('978-1-5266-2244-0'), true);
  assertEquals(looksLikeIsbn('piranesi'), false);
  assertEquals(looksLikeIsbn('2020'), false);
  assertEquals(looksLikeIsbn('9781526622441'), false); // bad checksum: search it as text
});
