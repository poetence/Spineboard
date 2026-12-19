import { secureStorage, splitIntoChunks } from './secure-storage';

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => void mockStore.set(k, v)),
  deleteItemAsync: jest.fn(async (k: string) => void mockStore.delete(k)),
}));

beforeEach(() => mockStore.clear());

describe('secureStorage', () => {
  it('round-trips values larger than one chunk', async () => {
    const session = 'x'.repeat(5000);
    await secureStorage.setItem('sb-auth', session);
    expect(mockStore.get('sb-auth.n')).toBe('3');
    await expect(secureStorage.getItem('sb-auth')).resolves.toBe(session);
  });

  it('removes every chunk, including leftovers from a longer value', async () => {
    await secureStorage.setItem('k', 'a'.repeat(4000));
    await secureStorage.setItem('k', 'short');
    expect([...mockStore.keys()].sort()).toEqual(['k.0', 'k.n']);
    await secureStorage.removeItem('k');
    expect(mockStore.size).toBe(0);
  });

  it('treats a missing chunk as no session', async () => {
    await secureStorage.setItem('k', 'a'.repeat(4000));
    mockStore.delete('k.1');
    await expect(secureStorage.getItem('k')).resolves.toBeNull();
  });

  it('returns null when nothing is stored', async () => {
    await expect(secureStorage.getItem('missing')).resolves.toBeNull();
  });
});

describe('splitIntoChunks', () => {
  it('keeps an empty value as one empty chunk', () => {
    expect(splitIntoChunks('')).toEqual(['']);
  });
});
