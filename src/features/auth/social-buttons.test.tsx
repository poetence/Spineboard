import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import '@/i18n';

import { SocialButtons } from './social-buttons';

const mockSignIn = jest.fn();
jest.mock('./social-sign-in', () => ({
  SignInCancelled: class SignInCancelled extends Error {},
  signInWithProvider: (provider: string) => mockSignIn(provider),
}));
jest.mock('@/lib/env', () => ({
  env: {
    supabaseUrl: 'http://localhost',
    supabaseAnonKey: 'x'.repeat(20),
    authProviders: ['apple', 'google'],
  },
}));
jest.mock('expo-apple-authentication', () => {
  const { Pressable } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    AppleAuthenticationButtonType: { CONTINUE: 1 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
    AppleAuthenticationButton: ({ onPress }: { onPress: () => void }) => (
      <Pressable testID="apple-native" onPress={onPress} />
    ),
  };
});

const ios = Platform.OS;
beforeEach(() => mockSignIn.mockReset().mockResolvedValue(undefined));
afterEach(() => {
  Platform.OS = ios;
});

it('shows Apple first, then the Google button, and starts the chosen sign-in', async () => {
  Platform.OS = 'android';
  await render(<SocialButtons />);
  const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
  expect(buttons).toEqual(['Continue with Apple', 'Continue with Google']);

  await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Continue with Apple' }));
  expect(mockSignIn.mock.calls).toEqual([['google'], ['apple']]);
});

it("uses Apple's own button on iOS", async () => {
  Platform.OS = 'ios';
  await render(<SocialButtons />);
  await fireEvent.press(screen.getByTestId('apple-native'));
  expect(mockSignIn).toHaveBeenCalledWith('apple');
});
