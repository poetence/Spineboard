import { render, screen } from '@testing-library/react-native';

import '@/i18n';

import { SiteHeader } from './site-header';

let mockPath = '/';
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    usePathname: () => mockPath,
    Link: ({ href, dismissTo, ...props }: { href: string; dismissTo?: boolean }) => (
      <Text
        {...props}
        role="link"
        testID={href}
        accessibilityHint={dismissTo ? 'dismissTo' : undefined}
      />
    ),
  };
});

it.each([
  ['/', 'Home'],
  ['/ranked', 'Ranked'],
  ['/log', 'Log a book'],
])('at %s, marks only %s as the current page', async (path, label) => {
  mockPath = path;
  await render(<SiteHeader />);
  const current = screen.getAllByRole('link').filter((l) => l.props['aria-current'] === 'page');
  expect(current).toHaveLength(1);
  expect(current[0]).toHaveTextContent(label);
});

it('returns to the tabs already open instead of stacking another copy', async () => {
  mockPath = '/book/w1';
  await render(<SiteHeader />);
  for (const link of screen.getAllByRole('link')) {
    expect(link.props.accessibilityHint).toBe('dismissTo');
  }
});

it('marks nothing on a page outside the menu', async () => {
  mockPath = '/book/w1';
  await render(<SiteHeader />);
  const links = screen.getAllByRole('link');
  expect(links.some((l) => l.props['aria-current'])).toBe(false);
  expect(links.map((l) => l.props.testID)).toEqual([
    '/',
    '/',
    '/search',
    '/ranked',
    '/profile',
    '/log',
  ]);
});
