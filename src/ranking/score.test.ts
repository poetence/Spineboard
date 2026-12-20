import { BUCKETS } from './constants';
import { bucketForRating, rankedList, scoreFor, scoreTenths, scoresVisible } from './score';

describe('scoreFor', () => {
  it('matches the worked example in the plan (4 loved books)', () => {
    expect([0, 1, 2, 3].map((i) => scoreFor('loved', i, 4))).toEqual([10, 9.3, 8.5, 7.8]);
  });

  it('puts every bucket’s best book at the top of its band', () => {
    expect(scoreFor('loved', 0, 1)).toBe(10);
    expect(scoreFor('fine', 0, 37)).toBe(6.9);
    expect(scoreFor('disliked', 0, 3)).toBe(3.9);
  });

  it('never leaves the band and never rises as you go down a bucket', () => {
    for (const bucket of BUCKETS) {
      for (let size = 1; size <= 200; size++) {
        let previous = Infinity;
        for (let i = 0; i < size; i++) {
          const s = scoreTenths(bucket, i, size);
          expect(s).toBeLessThanOrEqual(previous);
          previous = s;
        }
        expect(scoreTenths(bucket, size - 1, size)).toBeGreaterThan(
          { loved: 70, fine: 40, disliked: 0 }[bucket] - 1,
        );
      }
    }
  });

  it('keeps buckets apart: the worst loved book outscores the best fine one', () => {
    for (const size of [1, 2, 10, 1000]) {
      expect(scoreFor('loved', size - 1, size)).toBeGreaterThan(scoreFor('fine', 0, 1));
      expect(scoreFor('fine', size - 1, size)).toBeGreaterThan(scoreFor('disliked', 0, 1));
    }
  });

  it('rounds half up (7.75 → 7.8, 9.25 → 9.3)', () => {
    expect(scoreTenths('loved', 3, 4)).toBe(78);
    expect(scoreTenths('loved', 1, 4)).toBe(93);
  });

  it('rejects positions outside the bucket', () => {
    expect(() => scoreFor('loved', 4, 4)).toThrow(RangeError);
    expect(() => scoreFor('loved', 0, 0)).toThrow(RangeError);
  });
});

describe('bucketForRating', () => {
  it('suggests a bucket from stars', () => {
    expect(bucketForRating(5)).toBe('loved');
    expect(bucketForRating(4)).toBe('loved');
    expect(bucketForRating(3.5)).toBe('fine');
    expect(bucketForRating(2.5)).toBe('fine');
    expect(bucketForRating(2)).toBe('disliked');
    expect(bucketForRating(0.5)).toBe('disliked');
    expect(bucketForRating(null)).toBeNull();
  });
});

describe('rankedList', () => {
  const entries = [
    { workId: 'f0', bucket: 'fine' as const, position: 0 },
    { workId: 'l1', bucket: 'loved' as const, position: 1 },
    { workId: 'd0', bucket: 'disliked' as const, position: 0 },
    { workId: 'l0', bucket: 'loved' as const, position: 0 },
  ];

  it('orders loved → fine → disliked and hides scores below the threshold', () => {
    const list = rankedList(entries);
    expect(list.map((e) => [e.workId, e.overallRank, e.score])).toEqual([
      ['l0', 1, null],
      ['l1', 2, null],
      ['f0', 3, null],
      ['d0', 4, null],
    ]);
    expect(scoresVisible(4)).toBe(false);
  });

  it('shows scores from the fifth ranked book, and rank and score always agree', () => {
    const list = rankedList([...entries, { workId: 'f1', bucket: 'fine', position: 1 }]);
    expect(list.map((e) => e.score)).toEqual([10, 8.5, 6.9, 5.5, 3.9]);
    for (let i = 1; i < list.length; i++) {
      expect((list[i] as { score: number }).score).toBeLessThan(
        (list[i - 1] as { score: number }).score,
      );
    }
  });
});
