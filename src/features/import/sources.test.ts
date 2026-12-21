import { importRowSchema } from '@shared/schemas/import';

import { parseCsv } from './csv';
import {
  clip,
  dayOrder,
  halfStars,
  parseDate,
  parseExport,
  parseRanges,
  plainReview,
} from './sources';

const GOODREADS_HEADER =
  'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies';

function goodreads(...rows: string[]): string {
  return [GOODREADS_HEADER, ...rows].join('\r\n') + '\r\n';
}

const STORYGRAPH_HEADER =
  'Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?';

function storygraph(...rows: string[]): string {
  return '﻿' + [STORYGRAPH_HEADER, ...rows].join('\n');
}

function at<T>(list: T[], i: number): T {
  const item = list[i];
  if (item === undefined) throw new Error(`no item ${i}`);
  return item;
}

function parsed(csv: string) {
  const result = parseExport(csv);
  if (!result.ok) throw new Error(`expected a parse, got ${result.reason}`);
  // Every row must pass the server's schema as it stands.
  for (const row of result.value.rows) importRowSchema.parse(row);
  return result.value;
}

describe('parseCsv', () => {
  it('reads quoted fields, doubled quotes, embedded commas and line breaks', () => {
    expect(parseCsv('a,"b, c","say ""hi""","two\nlines"\r\n1,2,3,4\n')).toEqual([
      ['a', 'b, c', 'say "hi"', 'two\nlines'],
      ['1', '2', '3', '4'],
    ]);
  });

  it('drops the byte-order mark and blank lines, and keeps empty cells', () => {
    expect(parseCsv('﻿x,y\n\n,\n1,\n')).toEqual([
      ['x', 'y'],
      ['1', ''],
    ]);
  });
});

describe('cells', () => {
  it('rounds ratings to the nearest half star and treats 0 as none', () => {
    expect(halfStars('4')).toBe(4);
    expect(halfStars('3.75')).toBe(4);
    expect(halfStars('3.25')).toBe(3.5);
    expect(halfStars('0.1')).toBe(0.5);
    expect(halfStars('0')).toBeNull();
    expect(halfStars('')).toBeNull();
    expect(halfStars('nope')).toBeNull();
  });

  it('reads dates in either order and rejects impossible ones', () => {
    expect(parseDate('2024/03/09')).toBe('2024-03-09');
    expect(parseDate('2024-3-9')).toBe('2024-03-09');
    expect(parseDate('09/03/2024', 'dmy')).toBe('2024-03-09');
    expect(parseDate('09/03/2024', 'mdy')).toBe('2024-09-03');
    expect(parseDate('2023/02/29')).toBeNull();
    expect(parseDate('31/31/2024')).toBeNull();
    expect(parseDate('')).toBeNull();
  });

  it('works out the day order from any date that settles it', () => {
    expect(dayOrder(['13/02/2024'])).toBe('dmy');
    expect(dayOrder(['02/13/2024'])).toBe('mdy');
    expect(dayOrder(['01/02/2024', '2024/01/02'])).toBe('dmy');
  });

  it('turns review HTML into plain text', () => {
    expect(plainReview('Loved it.<br/><br/>Tom &amp; Jerry &#8212; <b>truly</b>&nbsp;great')).toBe(
      'Loved it.\n\nTom & Jerry — truly great',
    );
    expect(plainReview('<div><p>One</p><p>Two</p></div>')).toBe('One\n\nTwo');
    expect(plainReview('<br/>')).toBeNull();
    expect(plainReview('5 &lt; 6 &bogus;')).toBe('5 < 6 &bogus;');
  });

  it('reads StoryGraph date ranges', () => {
    expect(parseRanges('2025/01/10-2025/02/10, 2019/06/01-2019/07/15', 'dmy')).toEqual([
      { startedOn: '2025-01-10', finishedOn: '2025-02-10', open: false },
      { startedOn: '2019-06-01', finishedOn: '2019-07-15', open: false },
    ]);
    expect(parseRanges('2026/10/02-', 'dmy')).toEqual([
      { startedOn: '2026-10-02', finishedOn: null, open: true },
    ]);
    expect(parseRanges('2024/03/20', 'dmy')).toEqual([
      { startedOn: null, finishedOn: '2024-03-20', open: false },
    ]);
    expect(parseRanges('05/01/2024-20/01/2024', 'dmy')).toEqual([
      { startedOn: '2024-01-05', finishedOn: '2024-01-20', open: false },
    ]);
    expect(parseRanges('sometime, ', 'dmy')).toEqual([]);
  });
});

describe('clip', () => {
  it('never cuts an emoji in half', () => {
    expect(clip('ab📚', 3)).toBe('ab');
    expect(clip('ab📚', 4)).toBe('ab📚');
    expect(clip('abc', 2)).toBe('ab');
  });

  it('keeps every row acceptable to the server, emoji at the limit or not', () => {
    const title = 'x'.repeat(499) + '📚';
    const { rows } = parsed(goodreads(`1,${title},Ann Author,,,,,0,,,,,,,,,,,to-read,,,,0,0`));
    expect(at(rows, 0).title).toBe('x'.repeat(499));
  });
});

describe('Goodreads', () => {
  it('maps shelves, the read, rating, review, spoilers and ISBNs', () => {
    const { source, rows, skipped } = parsed(
      goodreads(
        '1,"The Way of Kings (The Stormlight Archive, #1)",Brandon Sanderson,"Sanderson, Brandon",,"=""0765326353""","=""9780765326355""",5,4.65,Tor,Hardcover,1007,2010,2010,2021/04/02,2020/01/01,,,read,"Epic.<br/>Truly.",true,,1,0',
        '2,Dune,Frank  Herbert,"Herbert, Frank",,"=""""","=""""",0,4.27,Ace,Paperback,,,1965,,2024/05/01,to-read,to-read (#3),to-read,,,,0,0',
        '3,Piranesi,Susanna Clarke,"Clarke, Susanna",,"=""1526622424""","=""""",0,4.2,,,,,,,2024/05/01,currently-reading,,currently-reading,,,,0,0',
        '4,Ulysses,James Joyce,"Joyce, James",,,,2,3.7,,,,,,2019/08/01,2019/01/01,did-not-finish,,did-not-finish,,,,0,0',
        '5,,Nobody,,,,,0,,,,,,,,,,,read,,,,0,0',
      ),
    );
    expect(source).toBe('goodreads');
    expect(skipped).toBe(1);
    expect(rows).toHaveLength(4);

    const kings = at(rows, 0);
    const dune = at(rows, 1);
    const piranesi = at(rows, 2);
    const ulysses = at(rows, 3);
    expect(kings).toMatchObject({
      position: 0,
      title: 'The Way of Kings (The Stormlight Archive, #1)',
      author: 'Brandon Sanderson',
      isbn13: '9780765326355',
      shelf: 'read',
    });
    expect(kings.reads).toEqual([
      {
        status: 'finished',
        startedOn: null,
        finishedOn: '2021-04-02',
        rating: 5,
        review: 'Epic.\nTruly.',
        hasSpoilers: true,
        isReread: false,
      },
    ]);
    expect(dune).toMatchObject({
      author: 'Frank Herbert',
      isbn13: null,
      shelf: 'want_to_read',
      reads: [],
    });
    expect(piranesi).toMatchObject({ isbn13: '9781526622426', shelf: 'reading', reads: [] });
    expect(ulysses).toMatchObject({ shelf: 'dnf' });
    expect(ulysses.reads).toEqual([
      expect.objectContaining({ status: 'dnf', finishedOn: '2019-08-01', rating: 2 }),
    ]);
  });

  it('keeps a read shelf without a read when there is nothing to record', () => {
    const { rows } = parsed(goodreads('1,Emma,Jane Austen,,,,,0,,,,,,,,,,,read,,,,1,0'));
    expect(at(rows, 0)).toMatchObject({ shelf: 'read', reads: [] });
  });

  it('leaves out a review too long to keep, and counts it', () => {
    const long = 'x'.repeat(20001);
    const { rows, longReviews } = parsed(
      goodreads(`1,Emma,Jane Austen,,,,,4,,,,,,,2020/01/01,,,,read,${long},,,1,0`),
    );
    expect(longReviews).toBe(1);
    expect(at(at(rows, 0).reads, 0)).toMatchObject({ rating: 4, review: null });
  });
});

describe('StoryGraph', () => {
  it('maps statuses, every dated read, rereads and quarter-star ratings', () => {
    const { source, rows } = parsed(
      storygraph(
        'Circe,Madeline Miller,,9780316556347,hardcover,read,2025/01/01,2025/02/10,"2025/01/10-2025/02/10, 2019/06/01-2019/07/15",2,,,,,,,,3.75,"<div>Gorgeous &amp; sad.</div>",,,,No',
        'Middlemarch,"George Eliot, Someone Else",,SG-12345,paperback,currently-reading,2026/01/01,,2026/10/02-,0,,,,,,,,,,,,,No',
        'Moby-Dick,Herman Melville,,,paperback,did-not-finish,2020/01/01,,2020/03/01-2020/04/01,0,,,,,,,,1.5,,,,,No',
        'Beloved,Toni Morrison,,,,to-read,2020/01/01,,,0,,,,,,,,,,,,,No',
      ),
    );
    expect(source).toBe('storygraph');
    const circe = at(rows, 0);
    const middlemarch = at(rows, 1);
    const moby = at(rows, 2);
    const beloved = at(rows, 3);

    expect(circe).toMatchObject({
      isbn13: '9780316556347',
      shelf: 'read',
      author: 'Madeline Miller',
    });
    expect(circe.reads).toEqual([
      expect.objectContaining({
        finishedOn: '2019-07-15',
        isReread: false,
        rating: null,
        review: null,
      }),
      expect.objectContaining({
        finishedOn: '2025-02-10',
        isReread: true,
        rating: 4,
        review: 'Gorgeous & sad.',
      }),
    ]);
    expect(middlemarch).toMatchObject({ author: 'George Eliot', isbn13: null, shelf: 'reading' });
    expect(middlemarch.reads).toEqual([
      expect.objectContaining({ status: 'in_progress', startedOn: '2026-10-02', finishedOn: null }),
    ]);
    expect(moby.reads).toEqual([
      expect.objectContaining({
        status: 'dnf',
        startedOn: '2020-03-01',
        finishedOn: '2020-04-01',
        rating: 1.5,
      }),
    ]);
    expect(beloved).toMatchObject({ shelf: 'want_to_read', reads: [] });
  });

  it('falls back to Last Date Read, and to an undated read for a rating alone', () => {
    const { rows } = parsed(
      storygraph(
        'A,Ann Author,,,,read,,2023/05/05,,1,,,,,,,,4,,,,,No',
        'B,Bea Author,,,,read,,,,1,,,,,,,,3,,,,,No',
      ),
    );
    expect(at(rows, 0).reads).toEqual([
      expect.objectContaining({ finishedOn: '2023-05-05', rating: 4 }),
    ]);
    expect(at(rows, 1).reads).toEqual([expect.objectContaining({ finishedOn: null, rating: 3 })]);
  });

  it('reads month-first dates when the file says so', () => {
    const { rows } = parsed(
      storygraph('A,Ann Author,,,,read,,,"01/02/2023, 12/25/2023",1,,,,,,,,,,,,,No'),
    );
    expect(at(rows, 0).reads.map((r) => r.finishedOn)).toEqual(['2023-01-02', '2023-12-25']);
  });
});

describe('parseExport', () => {
  it('refuses files that are not an export, empty, or too big', () => {
    expect(parseExport('name,email\nx,y')).toEqual({ ok: false, reason: 'not_an_export' });
    expect(parseExport(goodreads())).toEqual({ ok: false, reason: 'empty' });
    const many = Array.from(
      { length: 5001 },
      (_, i) => `${i},T${i},A,,,,,0,,,,,,,,,,,to-read,,,,0,0`,
    );
    expect(parseExport(goodreads(...many))).toEqual({ ok: false, reason: 'too_many' });
  });
});
