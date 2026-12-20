import { personBookPath, publicUrl } from './share';

jest.mock('@/lib/env', () => ({ env: { webUrl: undefined } }));

describe('share links', () => {
  it('builds the person-on-a-book path, escaping both parts', () => {
    expect(personBookPath('ada_l', 'abc-123')).toBe('/u/ada_l/book/abc-123');
    expect(personBookPath('a b', 'x/y')).toBe('/u/a%20b/book/x%2Fy');
  });

  it('joins a configured base without doubling slashes', () => {
    expect(publicUrl('/u/ada', 'https://spineboard.example/')).toBe(
      'https://spineboard.example/u/ada',
    );
    expect(publicUrl('/u/ada', 'https://spineboard.example')).toBe(
      'https://spineboard.example/u/ada',
    );
  });
});
