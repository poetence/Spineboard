// Matching imported rows to search results (pure; no stack needed).
import { assert, assertEquals } from '@std/assert';
import {
  authorsMatch,
  cleanTitle,
  pickMatch,
  surname,
  titlesMatch,
} from '../_shared/books/match.ts';

Deno.test('Goodreads series suffixes are dropped', () => {
  assertEquals(cleanTitle('The Way of Kings (The Stormlight Archive, #1)'), 'The Way of Kings');
  assertEquals(cleanTitle('Dune (Dune #1)'), 'Dune');
  assertEquals(cleanTitle('Words of Radiance (The Stormlight Archive, #2.5)'), 'Words of Radiance');
  assertEquals(cleanTitle('Catch-22'), 'Catch-22', 'nothing to drop');
  assertEquals(cleanTitle('Notes (Selected)'), 'Notes (Selected)', 'only series numbers go');
});

Deno.test('titles match ignoring case, accents, punctuation, articles and subtitles', () => {
  assert(titlesMatch('The Hobbit', 'Hobbit'));
  assert(titlesMatch('Les Misérables', 'Les Miserables'));
  assert(titlesMatch('Sapiens: A Brief History of Humankind', 'Sapiens'));
  assert(titlesMatch('Pride & Prejudice', 'Pride and Prejudice'));
  assert(titlesMatch('Dune (Dune #1)', 'Dune'));
  assert(!titlesMatch('Dune Messiah', 'Dune'));
  assert(!titlesMatch('', 'Dune'));
});

Deno.test('authors match by surname', () => {
  assertEquals(surname('J.R.R. Tolkien'), 'tolkien');
  assertEquals(surname('Martin Luther King Jr.'), 'king');
  assert(authorsMatch('J. R. R. Tolkien', ['J.R.R. Tolkien']));
  assert(authorsMatch('Gabriel García Márquez', ['Gabriel Garcia Marquez']));
  // Surnames only, so relatives match too; the title has to match as well.
  assert(authorsMatch('Frank Herbert', ['Brian Herbert Jr', 'Kevin J. Anderson']));
  assert(!authorsMatch('Frank Herbert', ['Ursula K. Le Guin']));
  assert(!authorsMatch(null, ['Anyone']));
});

Deno.test('pickMatch takes the first candidate that is the same book', () => {
  const candidates = [
    { id: 'messiah', title: 'Dune Messiah', authors: ['Frank Herbert'] },
    { id: 'other', title: 'Dune', authors: ['Someone Else'] },
    { id: 'dune', title: 'Dune', authors: ['Frank Herbert'] },
  ];
  assertEquals(
    pickMatch({ title: 'Dune (Dune #1)', author: 'Frank Herbert' }, candidates)?.id,
    'dune',
  );
  assertEquals(pickMatch({ title: 'Children of Dune', author: 'Frank Herbert' }, candidates), null);
  assertEquals(pickMatch({ title: 'Dune', author: null }, candidates)?.id, 'other', 'exact title');
  assertEquals(pickMatch({ title: 'Dune: Deluxe', author: null }, candidates), null);
});
