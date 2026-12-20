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

describe('shareLink on web', () => {
  const original = { share: navigator.share, clipboard: navigator.clipboard };
  const setNavigator = (values: Partial<Navigator>) => {
    for (const [key, value] of Object.entries(values)) {
      Object.defineProperty(navigator, key, { value, configurable: true });
    }
  };
  let shareLink: typeof import('./share').shareLink;

  beforeAll(() => {
    jest.resetModules();
    jest.doMock('react-native', () => ({ Platform: { OS: 'web' }, Share: {} }));
    jest.doMock('@/lib/env', () => ({ env: { webUrl: undefined } }));
    shareLink = jest.requireActual<typeof import('./share')>('./share').shareLink;
  });
  afterEach(() => setNavigator(original as Partial<Navigator>));

  it('copies the link when there is no share sheet', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    setNavigator({ share: undefined, clipboard: { writeText } as unknown as Clipboard });
    await expect(shareLink('Hi', 'https://x.test/a')).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith('Hi https://x.test/a');
  });

  it('says so when it cannot copy either (no clipboard, or access denied)', async () => {
    setNavigator({ share: undefined, clipboard: undefined });
    await expect(shareLink('Hi', 'https://x.test/a')).resolves.toBe('manual');
    const writeText = jest.fn().mockRejectedValue(new Error('denied'));
    setNavigator({ clipboard: { writeText } as unknown as Clipboard });
    await expect(shareLink('Hi', 'https://x.test/a')).resolves.toBe('manual');
  });
});
