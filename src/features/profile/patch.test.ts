import { profilePatch } from './patch';
import type { Profile } from './queries';

const profile = {
  id: 'u1',
  username: 'reader',
  display_name: 'Reader',
  bio: null,
} as Profile;

describe('profilePatch', () => {
  it('is empty when nothing changed', () => {
    expect(profilePatch(profile, { username: 'reader', displayName: 'Reader', bio: '' })).toEqual(
      {},
    );
  });

  it('only includes changed fields', () => {
    expect(profilePatch(profile, { username: 'reader', displayName: 'Reader', bio: 'Hi' })).toEqual(
      {
        bio: 'Hi',
      },
    );
  });

  it('clears text fields when emptied', () => {
    expect(profilePatch(profile, { username: 'reader', displayName: '  ', bio: '' })).toEqual({
      display_name: null,
    });
  });
});
