import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { ReviewText } from './review-text';

describe('ReviewText', () => {
  it('hides spoiler reviews until the reader asks', async () => {
    await render(<ReviewText review="The house is the ocean." hasSpoilers />);
    expect(screen.queryByText('The house is the ocean.')).toBeNull();
    expect(screen.getByText('This review contains spoilers.')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Show review' }));
    expect(screen.getByText('The house is the ocean.')).toBeOnTheScreen();
  });

  it('shows reviews without spoilers straight away', async () => {
    await render(<ReviewText review="Quietly wonderful." hasSpoilers={false} />);
    expect(screen.getByText('Quietly wonderful.')).toBeOnTheScreen();
  });
});
