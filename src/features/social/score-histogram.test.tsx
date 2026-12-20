import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { ScoreHistogram } from './score-histogram';

describe('ScoreHistogram', () => {
  const bins = [0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 1];

  it('labels every bin for screen readers', async () => {
    await render(<ScoreHistogram bins={bins} />);
    expect(screen.getByRole('button', { name: 'Scored 0–0.9: 0 books' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Scored 7–7.9: 1 book' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Scored 10: 1 book' })).toBeOnTheScreen();
  });

  it('reads out the busiest bin, then whichever bar is tapped', async () => {
    await render(<ScoreHistogram bins={bins} />);
    expect(screen.getByText('Scored 8–8.9: 2 books')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Scored 10: 1 book' }));
    expect(screen.getByText('Scored 10: 1 book')).toBeOnTheScreen();
  });
});
