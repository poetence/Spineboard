import type { PersonSummary } from './queries';

// The name to show for a person: their display name, else @username.
export function displayName(person: Pick<PersonSummary, 'username' | 'display_name'>): string {
  return person.display_name?.trim() || `@${person.username}`;
}
