import { ratingFromPosition, starFill, stepRating, ratingGesture } from './rating';

describe('ratingFromPosition', () => {
  it('maps touches to half stars, start to end', () => {
    expect(ratingFromPosition(1, 200)).toBe(0.5);
    expect(ratingFromPosition(19, 200)).toBe(0.5);
    expect(ratingFromPosition(21, 200)).toBe(1);
    expect(ratingFromPosition(100, 200)).toBe(2.5);
    expect(ratingFromPosition(199, 200)).toBe(5);
    expect(ratingFromPosition(500, 200)).toBe(5);
    expect(ratingFromPosition(-5, 200)).toBe(0.5);
  });

  it('mirrors touches in right-to-left layouts', () => {
    expect(ratingFromPosition(199, 200, true)).toBe(0.5);
    expect(ratingFromPosition(1, 200, true)).toBe(5);
  });
});

describe('stepRating', () => {
  it('steps by half stars and clears below the minimum', () => {
    expect(stepRating(null, 1)).toBe(0.5);
    expect(stepRating(4.5, 1)).toBe(5);
    expect(stepRating(5, 1)).toBe(5);
    expect(stepRating(0.5, -1)).toBeNull();
    expect(stepRating(null, -1)).toBeNull();
  });
});

describe('starFill', () => {
  it('fills whole and half stars', () => {
    expect([0, 1, 2, 3, 4].map((i) => starFill(3.5, i))).toEqual([1, 1, 1, 0.5, 0]);
    expect(starFill(null, 0)).toBe(0);
  });
});

describe('ratingGesture', () => {
  it.each([
    [0, 0, 'tap'],
    [7, -7, 'tap'],
    [8, 0, 'drag'],
    [-30, 12, 'drag'],
    [0, -8, 'scroll'],
    [12, 30, 'scroll'],
    [10, 10, 'scroll'],
  ])('reads a move of (%s, %s) as a %s', (dx, dy, expected) => {
    expect(ratingGesture(dx, dy)).toBe(expected);
  });
});
