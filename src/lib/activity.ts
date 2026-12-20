import type { QueryClient } from '@tanstack/react-query';

// Server state derived from a person's own activity by database triggers and functions: the home
// feed (feed_events) and profile stats. Anything that logs a read, changes a shelf or ranks a
// book refreshes these too. Literal keys (matching feedKeys.all and socialKeys' stats) keep this
// free of feature imports, which would be circular.
const ACTIVITY_KEYS = [['feed'], ['social', 'stats']] as const;

// Not awaited by callers: nothing on the screen that made the change waits on these.
export function invalidateActivity(queryClient: QueryClient): void {
  for (const queryKey of ACTIVITY_KEYS) void queryClient.invalidateQueries({ queryKey });
}
