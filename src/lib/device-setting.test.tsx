import { act, renderHook } from '@testing-library/react-native';

import { useDeviceSetting } from './device-setting';

const mockStore = new Map<string, string>();
let mockBlocked = false;
jest.mock('expo-secure-store', () => ({
  getItem: (k: string) => {
    if (mockBlocked) throw new Error('locked');
    return mockStore.get(k) ?? null;
  },
  setItem: (k: string, v: string) => {
    if (mockBlocked) throw new Error('locked');
    mockStore.set(k, v);
  },
}));

const VIEWS = ['wall', 'list'] as const;

it('starts on the first option, and saves a change', async () => {
  const { result } = await renderHook(() => useDeviceSetting('a', VIEWS));
  expect(result.current[0]).toBe('wall');
  await act(async () => result.current[1]('list'));
  expect(result.current[0]).toBe('list');
  expect(mockStore.get('spineboard.a')).toBe('list');
});

it('opens on the saved choice, and ignores one that no longer exists', async () => {
  mockStore.set('spineboard.b', 'list').set('spineboard.c', 'grid');
  const b = await renderHook(() => useDeviceSetting('b', VIEWS));
  expect(b.result.current[0]).toBe('list');
  const c = await renderHook(() => useDeviceSetting('c', VIEWS));
  expect(c.result.current[0]).toBe('wall');
});

it('still switches when storage is blocked', async () => {
  mockBlocked = true;
  const { result } = await renderHook(() => useDeviceSetting('d', VIEWS));
  await act(async () => result.current[1]('list'));
  expect(result.current[0]).toBe('list');
  mockBlocked = false;
});
