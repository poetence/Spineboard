import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import SignIn from '@/app/(auth)/sign-in';

const mockSignInWithPassword = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args) },
  },
}));
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));

beforeEach(() => mockSignInWithPassword.mockReset());

describe('Sign in screen', () => {
  it('validates the email before calling Supabase', async () => {
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), 'not-an-email');
    await fireEvent.changeText(screen.getByTestId('sign-in-password'), 'whatever1');
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    expect(await screen.findByText('Enter a valid email address.')).toBeOnTheScreen();
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });

  it('signs in with trimmed credentials', async () => {
    mockSignInWithPassword.mockResolvedValue({ error: null });
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), '  reader@example.com ');
    await fireEvent.changeText(screen.getByTestId('sign-in-password'), 'bookworm42');
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    await waitFor(() =>
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: 'reader@example.com',
        password: 'bookworm42',
      }),
    );
  });

  it('shows a translated message when Supabase rejects the credentials', async () => {
    const { AuthApiError } = jest.requireActual('@supabase/supabase-js');
    mockSignInWithPassword.mockResolvedValue({
      error: new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
    });
    await render(<SignIn />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), 'reader@example.com');
    await fireEvent.changeText(screen.getByTestId('sign-in-password'), 'wrongpass1');
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    expect(await screen.findByText('Email or password is incorrect.')).toBeOnTheScreen();
  });
});
