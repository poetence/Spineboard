import { Platform } from 'react-native';
import { PHOTO_BACKDROP } from '@/theme';

import { pickAvatarImage } from './avatar-image';

const mockLaunch = jest.fn();
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockLaunch() }));

// A recording stand-in for the manipulator's chainable context.
const mockSteps: string[] = [];
const mockSave = jest.fn();
jest.mock('expo-image-manipulator', () => {
  const context = {
    crop: () => (mockSteps.push('crop'), context),
    resize: () => (mockSteps.push('resize'), context),
    extent: (o: { backgroundColor: string }) => (
      mockSteps.push(`extent ${o.backgroundColor}`),
      context
    ),
    renderAsync: async () => ({ saveAsync: mockSave }),
  };
  return {
    ImageManipulator: { manipulate: () => context },
    SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  };
});

function picked(mimeType: string, width = 800, height = 600) {
  mockLaunch.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///photo', mimeType, width, height }],
  });
}

const os = Platform.OS;
beforeEach(() => {
  mockSteps.length = 0;
  mockSave.mockReset().mockResolvedValue({ base64: 'AAAA' });
});
afterEach(() => {
  Platform.OS = os;
});

it('crops photos to a centered square, resizes and saves a JPEG', async () => {
  picked('image/jpeg');
  const image = await pickAvatarImage();
  expect(image?.format).toBe('jpeg');
  expect(mockSteps).toEqual(['crop', 'resize']);
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ format: 'jpeg' }));
});

it('keeps transparency as WebP on a phone, where JPEG would turn it black', async () => {
  Platform.OS = 'android';
  picked('image/png', 400, 400);
  const image = await pickAvatarImage();
  expect(image?.format).toBe('webp');
  expect(mockSteps).toEqual([]);
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ format: 'webp' }));
});

it('draws a possibly transparent image on the photo backdrop on web, then saves a JPEG', async () => {
  Platform.OS = 'web';
  picked('image/png');
  const image = await pickAvatarImage();
  expect(image?.format).toBe('jpeg');
  expect(mockSteps).toEqual(['crop', 'resize', `extent ${PHOTO_BACKDROP}`]);
});

it('is null when the person cancels', async () => {
  mockLaunch.mockResolvedValue({ canceled: true, assets: null });
  expect(await pickAvatarImage()).toBeNull();
});
