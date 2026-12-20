import { act, renderHook } from '@testing-library/react-native';

import { useDebouncedValue } from './use-debounced-value';

jest.useFakeTimers();

it('only settles once the value stops changing', async () => {
  const { result, rerender } = await renderHook(
    ({ value }: { value: string }) => useDebouncedValue(value, 300),
    { initialProps: { value: 'p' } },
  );
  await rerender({ value: 'pi' });
  await act(() => jest.advanceTimersByTime(200));
  await rerender({ value: 'pir' });
  await act(() => jest.advanceTimersByTime(200));
  expect(result.current).toBe('p');
  await act(() => jest.advanceTimersByTime(150));
  expect(result.current).toBe('pir');
});
