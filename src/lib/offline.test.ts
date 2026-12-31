// Losing the connection: reads give up in seconds, nothing waits silently for it to come back, and
// what's on screen refreshes when it does. Runs the app's real query and Supabase clients.
import { MutationObserver, onlineManager, QueryObserver } from '@tanstack/react-query';

import { callFunction } from './api';
import { isNetworkError } from './error-message';
import { queryClient } from './query-client';
import { supabase } from './supabase';

jest.mock('./env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
jest.mock('./secure-storage', () => ({
  secureStorage: {
    getItem: async () => null,
    setItem: async () => {},
    removeItem: async () => {},
  },
}));

const realFetch = global.fetch;
const mockFetch = jest.fn();

async function readBooks() {
  const { data, error } = await supabase.from('works').select('id');
  if (error) throw error;
  return data;
}

beforeEach(() => {
  jest.useFakeTimers();
  mockFetch.mockReset();
  mockFetch.mockRejectedValue(new TypeError('Network request failed'));
  global.fetch = mockFetch;
});
afterEach(() => {
  queryClient.clear();
  onlineManager.setOnline(true);
  global.fetch = realFetch;
  jest.useRealTimers();
});

describe.each([
  ['the connection is down', true],
  ['the device says it is offline', false],
])('when %s', (_, online) => {
  beforeEach(() => onlineManager.setOnline(online));

  it('a read fails within 5 seconds, after three tries', async () => {
    const observer = new QueryObserver(queryClient, { queryKey: ['books'], queryFn: readBooks });
    const stop = observer.subscribe(() => {});
    await jest.advanceTimersByTimeAsync(5_000);
    const result = observer.getCurrentResult();
    expect(result.status).toBe('error');
    expect(isNetworkError(result.error)).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(3);
    stop();
  });

  it('a write fails at once', async () => {
    const observer = new MutationObserver(queryClient, {
      mutationFn: () => callFunction('log-read', {}),
    });
    const failed = jest.fn();
    observer.mutate().catch(failed);
    await jest.advanceTimersByTimeAsync(100);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: 'network' }));
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});

it('coming back online retries a failed fetch even when the data is recent', async () => {
  queryClient.mount();
  queryClient.setQueryData(['books'], [{ id: 'old' }]);
  const observer = new QueryObserver(queryClient, { queryKey: ['books'], queryFn: readBooks });
  const stop = observer.subscribe(() => {});
  onlineManager.setOnline(false);
  void observer.refetch();
  await jest.advanceTimersByTimeAsync(5_000);
  expect(observer.getCurrentResult()).toMatchObject({ status: 'error', data: [{ id: 'old' }] });

  mockFetch.mockImplementation(async () => new Response('[{"id":"1"}]', { status: 200 }));
  onlineManager.setOnline(true);
  await jest.advanceTimersByTimeAsync(100);
  expect(observer.getCurrentResult()).toMatchObject({ status: 'success', data: [{ id: '1' }] });
  stop();
  queryClient.unmount();
});

it('coming back online loads what failed', async () => {
  onlineManager.setOnline(false);
  // The app's QueryClientProvider mounts the client, which is what listens for reconnects.
  queryClient.mount();
  const observer = new QueryObserver(queryClient, { queryKey: ['books'], queryFn: readBooks });
  const stop = observer.subscribe(() => {});
  await jest.advanceTimersByTimeAsync(5_000);
  expect(observer.getCurrentResult().status).toBe('error');

  mockFetch.mockImplementation(async () => new Response('[{"id":"1"}]', { status: 200 }));
  onlineManager.setOnline(true);
  await jest.advanceTimersByTimeAsync(100);
  expect(observer.getCurrentResult().data).toEqual([{ id: '1' }]);
  stop();
  queryClient.unmount();
});
