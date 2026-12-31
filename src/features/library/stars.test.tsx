// The star input shares its touches with the page it scrolls in: only a tap or a sideways drag rates.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import '@/i18n';

import { StarRatingInput } from './stars';

const mockChange = jest.fn();

function Harness({ initial }: { initial: number | null }) {
  const [value, setValue] = useState(initial);
  return (
    <StarRatingInput
      value={value}
      onChange={(next) => {
        mockChange(next);
        setValue(next);
      }}
    />
  );
}

async function stars(initial: number | null = null) {
  await render(<Harness initial={initial} />);
  await fireEvent(input(), 'layout', { nativeEvent: { layout: { width: 200 } } });
}
const input = () => screen.getByLabelText('Rating');
const touch = (x: number, y: number, type = 'touchstart') => ({
  nativeEvent: { type, locationX: x, locationY: y, pageX: x + 20, pageY: y + 400 },
});

// Touches down at the first point, moves through the rest and lifts at the last.
async function gesture(...points: [number, number][]) {
  const [first, ...moves] = points;
  await fireEvent(input(), 'responderGrant', touch(...first!));
  for (const p of moves) await fireEvent(input(), 'responderMove', touch(...p));
  await fireEvent(input(), 'responderRelease', touch(...points[points.length - 1]!));
}

beforeEach(() => mockChange.mockReset());

describe('StarRatingInput', () => {
  it('rates with a tap, even a slightly shaky one', async () => {
    await stars();
    await gesture([150, 20], [152, 23]);
    expect(mockChange.mock.calls).toEqual([[4]]);
  });

  it('clears the rating with a tap on it', async () => {
    await stars(4);
    await gesture([150, 20], [151, 21]);
    expect(mockChange.mock.calls).toEqual([[null]]);
  });

  it('rates with a sideways drag, wherever it wanders after that', async () => {
    await stars();
    await gesture([30, 20], [70, 22], [110, 60], [190, 90]);
    expect(mockChange).toHaveBeenLastCalledWith(5);
    expect(mockChange).not.toHaveBeenCalledWith(null);
  });

  it.each([null, 2])('leaves a rating of %s alone when the page is scrolled', async (initial) => {
    await stars(initial);
    await gesture([150, 20], [151, 5], [153, -60], [190, -70]);
    expect(mockChange).not.toHaveBeenCalled();
  });

  it('rates with a mouse press that slips up or down', async () => {
    await stars();
    await fireEvent(input(), 'responderGrant', touch(110, 20, 'mousedown'));
    await fireEvent(input(), 'responderMove', touch(113, 32, 'mousemove'));
    await fireEvent(input(), 'responderMove', touch(190, 34, 'mousemove'));
    await fireEvent(input(), 'responderRelease', touch(190, 34, 'mouseup'));
    expect(mockChange).toHaveBeenLastCalledWith(5);
  });

  it('keeps the rating when a mouse press on it is dragged away', async () => {
    await stars(4);
    await fireEvent(input(), 'responderGrant', touch(150, 20, 'mousedown'));
    await fireEvent(input(), 'responderMove', touch(150, 120, 'mousemove'));
    await fireEvent(input(), 'responderRelease', touch(150, 120, 'mouseup'));
    expect(mockChange).not.toHaveBeenCalledWith(null);
  });

  it('never takes a touch back once the page is scrolling', async () => {
    await stars();
    expect(input().props.onStartShouldSetResponder()).toBe(true);
    expect(input().props.onMoveShouldSetResponder).toBeUndefined();
  });

  it('gives the touch up to the page unless it is a drag', async () => {
    await stars();
    const yields = (type = 'scroll') =>
      input().props.onResponderTerminationRequest({ nativeEvent: { type } }) as boolean;
    await fireEvent(input(), 'responderGrant', touch(150, 20));
    expect(yields()).toBe(true);
    // A long press on the web, which may still turn into a drag.
    expect(yields('contextmenu')).toBe(false);
    await fireEvent(input(), 'responderMove', touch(110, 20));
    expect(yields()).toBe(false);
  });
});
