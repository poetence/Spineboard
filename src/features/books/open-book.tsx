// Where a book's cover leads. The book page needs an account, so on someone's public profile a
// signed-out visitor goes to that person's public page for the book instead.
import { router } from 'expo-router';
import { createContext, type ReactNode, useContext } from 'react';

const PublicOwner = createContext<string | null>(null);

// username: whose public pages to use, or null for the normal book page.
export function BookLinks({
  username,
  children,
}: {
  username: string | null;
  children: ReactNode;
}) {
  return <PublicOwner.Provider value={username}>{children}</PublicOwner.Provider>;
}

export function useOpenBook() {
  const username = useContext(PublicOwner);
  return (workId: string) =>
    username === null
      ? router.push({ pathname: '/book/[id]', params: { id: workId } })
      : router.push({ pathname: '/u/[username]/book/[workId]', params: { username, workId } });
}
