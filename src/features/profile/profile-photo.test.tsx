import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { ProfilePhoto } from './profile-photo';
import type { AvatarImage } from './avatar-image';
import type { Profile } from './queries';

const mockPick = jest.fn<Promise<AvatarImage | null>, []>();
const mockSet = jest.fn();
const mockRemove = jest.fn();
jest.mock('./avatar-image', () => ({ pickAvatarImage: () => mockPick() }));
jest.mock('./queries', () => ({
  useSetAvatar: () => ({ mutate: mockSet, reset: jest.fn(), isPending: false, error: null }),
  useRemoveAvatar: () => ({ mutate: mockRemove, reset: jest.fn(), isPending: false, error: null }),
}));
jest.mock('@/lib/env', () => ({ env: { supabaseUrl: 'http://localhost' } }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const profile = (avatar_path: string | null) =>
  ({ id: 'me', username: 'ada', display_name: 'Ada', avatar_path }) as Profile & {
    username: string;
  };

beforeEach(() => jest.clearAllMocks());

it('uploads the photo the person picks', async () => {
  const image: AvatarImage = { bytes: new ArrayBuffer(4), format: 'jpeg' };
  mockPick.mockResolvedValue(image);
  await render(<ProfilePhoto profile={profile(null)} />);
  expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Add a photo' }));
  expect(mockSet).toHaveBeenCalledWith(image, expect.anything());
});

it('does nothing when they cancel', async () => {
  mockPick.mockResolvedValue(null);
  await render(<ProfilePhoto profile={profile(null)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a photo' }));
  expect(mockSet).not.toHaveBeenCalled();
});

it('says so when the photo can’t be read', async () => {
  mockPick.mockRejectedValue(new Error('unsupported'));
  await render(<ProfilePhoto profile={profile(null)} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a photo' }));
  expect(screen.getByText('That photo couldn’t be used. Try a different one.')).toBeOnTheScreen();
  expect(mockSet).not.toHaveBeenCalled();
});

it('offers change and remove once there is a photo', async () => {
  await render(<ProfilePhoto profile={profile('me/x.jpg')} />);
  expect(screen.getByRole('button', { name: 'Change photo' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove photo' }));
  expect(mockRemove).toHaveBeenCalled();
});
