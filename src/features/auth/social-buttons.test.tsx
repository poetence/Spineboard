import { fireEvent, render, screen } from '@testing-library/react-native';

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

it('shows Apple first, then the Google button, and starts the chosen sign-in', async () => {
  mockSignIn.mockResolvedValue(undefined);
  await render(<SocialButtons />);
  const buttons = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel);
  expect(buttons).toEqual(['Continue with Apple', 'Continue with Google']);

  await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
  expect(mockSignIn).toHaveBeenCalledWith('google');
});
