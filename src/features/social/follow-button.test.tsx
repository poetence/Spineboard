import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { FollowButton } from './follow-button';
import type { Relationship } from './queries';

const mockMutate = jest.fn();
let mockRelationship: Relationship | undefined;
let mockRelationshipError: Error | null = null;
const mockRefetch = jest.fn();

jest.mock('./queries', () => ({
  useRelationship: () => ({
    data: mockRelationship,
    isFetching: false,
    isError: mockRelationshipError !== null,
    error: mockRelationshipError,
    refetch: mockRefetch,
  }),
  useFollow: () => ({ mutate: mockMutate, isPending: false, error: null }),
}));
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));

function relationship(r: Partial<Relationship>): Relationship {
  return { following: 'none', followsMe: 'none', muted: false, ...r };
}

beforeEach(() => {
  mockMutate.mockClear();
  mockRefetch.mockClear();
  mockRelationshipError = null;
});

describe('FollowButton', () => {
  it('follows a public account in one tap', async () => {
    mockRelationship = relationship({});
    await render(<FollowButton userId="u1" isPrivate={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Follow' }));
    expect(mockMutate).toHaveBeenCalledWith({ userId: 'u1', action: 'follow' });
  });

  it('asks to follow a private account, and offers Follow back to a follower', async () => {
    mockRelationship = relationship({});
    const { rerender } = await render(<FollowButton userId="u1" isPrivate />);
    expect(screen.getByRole('button', { name: 'Request to follow' })).toBeOnTheScreen();

    mockRelationship = relationship({ followsMe: 'accepted' });
    await rerender(<FollowButton userId="u1" isPrivate={false} />);
    expect(screen.getByRole('button', { name: 'Follow back' })).toBeOnTheScreen();
  });

  it('takes two taps to unfollow', async () => {
    mockRelationship = relationship({ following: 'accepted' });
    await render(<FollowButton userId="u1" isPrivate={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Following' }));
    expect(mockMutate).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Tap again to unfollow' }));
    expect(mockMutate).toHaveBeenCalledWith({ userId: 'u1', action: 'unfollow' });
  });

  it('takes two taps to cancel a pending request', async () => {
    mockRelationship = relationship({ following: 'pending' });
    await render(<FollowButton userId="u1" isPrivate />);
    await fireEvent.press(screen.getByRole('button', { name: 'Requested' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Tap again to cancel request' }));
    expect(mockMutate).toHaveBeenCalledWith({ userId: 'u1', action: 'unfollow' });
  });

  it('offers a retry when the follow state can’t load, instead of spinning', async () => {
    mockRelationship = undefined;
    mockRelationshipError = new Error('offline');
    await render(<FollowButton userId="u1" isPrivate={false} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(mockRefetch).toHaveBeenCalled();
    expect(mockMutate).not.toHaveBeenCalled();
  });
});
