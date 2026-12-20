import { peopleQuery } from './search';

describe('peopleQuery', () => {
  it('needs at least two characters', () => {
    expect(peopleQuery('')).toBeNull();
    expect(peopleQuery(' a ')).toBeNull();
    expect(peopleQuery('@a')).toBeNull();
  });

  it('drops a leading @ and keeps names', () => {
    expect(peopleQuery('@ana')).toBe('ana');
    expect(peopleQuery('Zoë')).toBe('Zoë');
  });

  it('removes characters that would break the PostgREST filter', () => {
    expect(peopleQuery('ana,(id.eq.1)')).toBe('ana*id*eq*1');
    expect(peopleQuery('a%b*c')).toBe('a*b*c');
  });

  it('escapes underscores so they match literally', () => {
    expect(peopleQuery('book_worm')).toBe('book\\_worm');
  });

  it('turns spaces into wildcards and caps the length', () => {
    expect(peopleQuery('  ana   maria ')).toBe('ana*maria');
    expect(peopleQuery('x'.repeat(100))).toHaveLength(40);
  });
});
