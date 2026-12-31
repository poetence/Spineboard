import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { FeedCard } from './feed-card';
import { type FeedItem, toFeedItem } from './queries';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('@/lib/env', () => ({
  env: { supabaseUrl: 'http://localhost', supabaseAnonKey: 'x'.repeat(20), authProviders: [] },
}));

const ada = { id: 'ada', username: 'ada', display_name: 'Ada', avatar_path: null };
const bo = { id: 'bo', username: 'bo', display_name: null, avatar_path: null };
const work = { id: 'w1', title: 'Piranesi', cover_id: null, author: 'Susanna Clarke' };

function item(overrides: Partial<FeedItem>): FeedItem {
  return {
    id: 'e1',
    type: 'finished_read',
    createdAt: new Date().toISOString(),
    actor: ada,
    work,
    read: null,
    subject: null,
    ranked: null,
    ...overrides,
  };
}

beforeEach(() => mockPush.mockClear());

describe('FeedCard', () => {
  it('shows a ranked book with its rank and score', async () => {
    await render(
      <FeedCard
        item={item({ type: 'ranked', ranked: { bucket: 'loved', rank: 3, score: 9.6 } })}
        viewerId="me"
      />,
    );
    expect(screen.getByText('Ada ranked')).toBeTruthy();
    expect(screen.getByText('#3 · 9.6')).toBeTruthy();
    expect(screen.getByText('Loved it')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Piranesi, by Susanna Clarke'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/book/[id]', params: { id: 'w1' } });
  });

  it('shows only the rank while scores are hidden', async () => {
    await render(
      <FeedCard
        item={item({ type: 'ranked', ranked: { bucket: 'fine', rank: 2, score: null } })}
        viewerId="me"
      />,
    );
    expect(screen.getByText('#2')).toBeTruthy();
  });

  it('hides a spoiler review until the reader reveals it', async () => {
    await render(
      <FeedCard
        item={item({
          read: {
            id: 'r1',
            rating: 4.5,
            review: 'The house is the world.',
            has_spoilers: true,
            is_reread: false,
          },
        })}
        viewerId="me"
      />,
    );
    expect(screen.queryByText('The house is the world.')).toBeNull();
    await fireEvent.press(screen.getAllByLabelText('Show review')[0]!);
    expect(screen.getByText('The house is the world.')).toBeTruthy();
  });

  it('offers Report on other people’s reviews, not your own', async () => {
    const read = {
      id: 'r1',
      rating: null,
      review: 'Lovely.',
      has_spoilers: false,
      is_reread: false,
    };
    const { rerender } = await render(<FeedCard item={item({ read })} viewerId="me" />);
    await fireEvent.press(screen.getByLabelText('Report this review by Ada'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/report',
      params: { targetType: 'read', targetId: 'r1', name: 'Ada' },
    });
    await rerender(<FeedCard item={item({ read })} viewerId="ada" />);
    expect(screen.queryByLabelText('Report this review by Ada')).toBeNull();
  });

  it('describes a follow between two people', async () => {
    await render(
      <FeedCard item={item({ type: 'followed', work: null, subject: bo })} viewerId="me" />,
    );
    expect(screen.getByText('Ada followed @bo')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/u/[username]',
      params: { username: 'bo' },
    });
  });
});

describe('toFeedItem', () => {
  const row = {
    id: 'e1',
    type: 'ranked' as const,
    created_at: '2026-12-20T10:00:00Z',
    payload: { bucket: 'loved', rank: 1, score: null },
    actor: ada,
    subject: null,
    cover: null,
    works: { id: 'w1', title: 'Piranesi', default_cover_id: null, work_authors: [] },
    reads: null,
  };

  it("shows the cover the person chose, else the book's default", () => {
    expect(toFeedItem({ ...row, cover: 'penguin' })?.work?.cover_id).toBe('penguin');
    const plain = { ...row, works: { ...row.works, default_cover_id: 'default' } };
    expect(toFeedItem(plain)?.work?.cover_id).toBe('default');
  });

  it('reads the ranked payload', () => {
    expect(toFeedItem(row)?.ranked).toEqual({ bucket: 'loved', rank: 1, score: null });
  });

  it('drops rows whose actor or book the viewer can’t see', () => {
    expect(toFeedItem({ ...row, actor: null })).toBeNull();
    expect(toFeedItem({ ...row, works: null })).toBeNull();
    expect(toFeedItem({ ...row, type: 'followed', works: null })).toBeNull();
  });
});
