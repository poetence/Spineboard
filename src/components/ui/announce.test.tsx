import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { Announce, LiveRegion } from './announce';

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  jest.useRealTimers();
});

it('on web, changes the text of one live region that stays on the page', async () => {
  Platform.OS = 'web';
  jest.useFakeTimers();
  const view = await render(
    <>
      <LiveRegion />
      <Announce key="first" message="Dune or Circe?" />
    </>,
  );
  await act(async () => jest.advanceTimersByTime(50));
  const region = screen.getByText('Dune or Circe?');
  expect(region).toHaveProp('accessibilityLiveRegion', 'polite');

  // A new step (a fresh Announce) updates the same region.
  await view.rerender(
    <>
      <LiveRegion />
      <Announce key="second" message="Dune or Piranesi?" />
    </>,
  );
  await act(async () => jest.advanceTimersByTime(50));
  expect(screen.getByText('Dune or Piranesi?')).toBe(region);
});

it('on native, announces through the platform screen reader', async () => {
  Platform.OS = 'android';
  const spy = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  await render(
    <>
      <LiveRegion />
      <Announce message="Dune is placed." />
    </>,
  );
  expect(spy).toHaveBeenCalledWith('Dune is placed.');
  expect(screen.queryByText('Dune is placed.')).toBeNull();
});
