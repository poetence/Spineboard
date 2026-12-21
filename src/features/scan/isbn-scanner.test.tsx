import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';

import '@/i18n';
import { ApiError } from '@/lib/api';

import { IsbnScanner } from './isbn-scanner';

const mockCallFunction = jest.fn();
jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, callFunction: (...args: unknown[]) => mockCallFunction(...args) };
});
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
jest.mock('@/lib/haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn() } }));

let mockFocused = true;
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useIsFocused: () => mockFocused,
}));

// The camera: records the scan handler it was given (undefined while not scanning).
let mockOnScan: ((result: { type: string; data: string }) => void) | undefined;
let mockCameraMounted = false;
jest.mock('expo-camera', () => ({
  useCameraPermissions: () => [{ granted: true, canAskAgain: true }, jest.fn()],
  CameraView: (props: { onBarcodeScanned?: typeof mockOnScan }) => {
    mockCameraMounted = true;
    mockOnScan = props.onBarcodeScanned;
    return null;
  },
}));

let client: QueryClient;
function renderScanner() {
  client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  return render(
    <QueryClientProvider client={client}>
      <IsbnScanner />
    </QueryClientProvider>,
  );
}

async function scan(data: string) {
  await act(async () => mockOnScan?.({ type: 'ean13', data }));
}

beforeEach(() => {
  mockCallFunction.mockReset();
  jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router').router.replace.mockReset();
  mockFocused = true;
  mockCameraMounted = false;
  mockOnScan = undefined;
});
afterEach(() => client.clear());

describe('IsbnScanner', () => {
  it('ignores barcodes that are not ISBNs, and says so', async () => {
    await renderScanner();
    await scan('5012345678900');
    expect(
      screen.getByText(
        'That barcode isn’t a book’s ISBN. Look for the one that starts with 978 or 979.',
      ),
    ).toBeOnTheScreen();
    expect(mockCallFunction).not.toHaveBeenCalled();
  });

  it('looks a book up once, however often the barcode is seen, then opens it', async () => {
    let finish: (value: { workId: string }) => void = () => {};
    mockCallFunction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await renderScanner();
    const handler = mockOnScan;
    await act(async () => {
      handler?.({ type: 'ean13', data: '9780765326355' });
      handler?.({ type: 'ean13', data: '9780765326355' });
    });
    expect(mockCallFunction).toHaveBeenCalledTimes(1);
    expect(mockCallFunction).toHaveBeenCalledWith('book-resolve', {
      ref: { source: 'isbn', id: '9780765326355' },
    });
    expect(screen.getByText('Looking up ISBN 9780765326355…')).toBeOnTheScreen();
    expect(mockOnScan).toBeUndefined();
    await act(async () => finish({ workId: 'w1' }));
    const { router } = jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router');
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/book/[id]', params: { id: 'w1' } });
  });

  it('says when no book has that ISBN, and can scan again', async () => {
    mockCallFunction.mockRejectedValue(new ApiError('book_not_found'));
    await renderScanner();
    await scan('9780765326355');
    expect(
      screen.getByText(
        'We couldn’t find a book with ISBN 9780765326355. Try searching by title instead.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Scan again' })).toBeOnTheScreen();
  });

  it('does not open the book if the scanner was left while looking it up', async () => {
    let finish: (value: { workId: string }) => void = () => {};
    mockCallFunction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const view = await renderScanner();
    await scan('9780765326355');
    // Another screen comes on top (Search, after "Search by title instead").
    mockFocused = false;
    await view.rerender(
      <QueryClientProvider client={client}>
        <IsbnScanner />
      </QueryClientProvider>,
    );
    await act(async () => finish({ workId: 'w1' }));
    const { router } = jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router');
    expect(router.replace).not.toHaveBeenCalled();
    // Back on the scanner, it's ready to scan again.
    mockFocused = true;
    await view.rerender(
      <QueryClientProvider client={client}>
        <IsbnScanner />
      </QueryClientProvider>,
    );
    expect(mockOnScan).toBeDefined();
  });

  it('keeps the camera off while another screen is on top', async () => {
    mockFocused = false;
    await renderScanner();
    expect(mockCameraMounted).toBe(false);
  });
});
