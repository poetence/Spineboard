import { type Answer, comparisonsFor, maxComparisons, replayAnswers, resolve } from './search';

const ANSWERS: Answer[] = ['better', 'worse', 'too_close'];

// Every answer sequence the search can be given for a bucket of `size`, to completion.
function allPaths(size: number): Answer[][] {
  const done: Answer[][] = [];
  const walk = (answers: Answer[]) => {
    const view = resolve(size, answers);
    if (view.done) {
      done.push(answers);
      return;
    }
    for (const a of ANSWERS) walk([...answers, a]);
  };
  walk([]);
  return done;
}

// Answers as a reader with a fixed "true" order would give them. Values: higher is better.
function truthfulAnswers(bucket: readonly number[], value: number): Answer[] {
  const answers: Answer[] = [];
  for (;;) {
    const view = resolve(bucket.length, answers);
    if (view.done) return answers;
    answers.push(value > (bucket[view.pivot] as number) ? 'better' : 'worse');
  }
}

// Small seeded PRNG so property runs are reproducible.
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('resolve', () => {
  it('places the first book without asking anything', () => {
    expect(resolve(0, [])).toEqual({ done: true, index: 0, asked: 0 });
  });

  it('compares against the middle book first', () => {
    expect(resolve(10, [])).toMatchObject({ done: false, pivot: 5 });
    expect(resolve(1, [])).toMatchObject({ done: false, pivot: 0 });
  });

  it('halves the range with each answer', () => {
    expect(resolve(10, ['better'])).toMatchObject({ pivot: 2, lo: 0, hi: 5 });
    expect(resolve(10, ['worse'])).toMatchObject({ pivot: 8, lo: 6, hi: 10 });
    expect(resolve(1, ['better'])).toEqual({ done: true, index: 0, asked: 1 });
    expect(resolve(1, ['worse'])).toEqual({ done: true, index: 1, asked: 1 });
  });

  it('places a "too close" book directly above the pivot', () => {
    expect(resolve(10, ['too_close'])).toEqual({ done: true, index: 5, asked: 1 });
    expect(resolve(10, ['worse', 'too_close'])).toEqual({ done: true, index: 8, asked: 2 });
  });

  it('rejects answers the search never asked for', () => {
    expect(() => resolve(1, ['worse', 'worse'])).toThrow(RangeError);
    expect(() => resolve(10, ['too_close', 'better'])).toThrow(RangeError);
    expect(() => resolve(-1, [])).toThrow(RangeError);
  });

  it('undo is dropping the last answer', () => {
    const answers: Answer[] = ['worse', 'better', 'worse'];
    expect(resolve(20, answers.slice(0, 2))).toEqual(resolve(20, ['worse', 'better']));
  });
});

describe('every answer path for small buckets', () => {
  for (let size = 0; size <= 9; size++) {
    it(`bucket of ${size}`, () => {
      const paths = allPaths(size);
      const reachable = new Set<number>();
      for (const answers of paths) {
        const view = resolve(size, answers);
        if (!view.done) throw new Error('path did not finish');
        reachable.add(view.index);
        expect(view.index).toBeGreaterThanOrEqual(0);
        expect(view.index).toBeLessThanOrEqual(size);
        expect(answers.length).toBeLessThanOrEqual(maxComparisons(size));
        // The final index is consistent with every answer given along the way.
        answers.forEach((answer, i) => {
          const step = resolve(size, answers.slice(0, i));
          if (step.done) throw new Error('asked after done');
          if (answer === 'better') expect(view.index).toBeLessThanOrEqual(step.pivot);
          if (answer === 'worse') expect(view.index).toBeGreaterThan(step.pivot);
          if (answer === 'too_close') expect(view.index).toBe(step.pivot);
        });
      }
      // Every slot, top to bottom, can be reached.
      expect([...reachable].sort((a, b) => a - b)).toEqual(
        Array.from({ length: size + 1 }, (_, i) => i),
      );
    });
  }
});

describe('truthful answers reconstruct the hidden order', () => {
  it('for every slot in buckets up to 40', () => {
    for (let size = 0; size <= 40; size++) {
      // Bucket best → worst: values size*2, …, 2. Slot t sits between neighbours.
      const bucket = Array.from({ length: size }, (_, i) => (size - i) * 2);
      for (let slot = 0; slot <= size; slot++) {
        const value = (size - slot) * 2 + 1;
        const answers = truthfulAnswers(bucket, value);
        expect(resolve(size, answers)).toMatchObject({ done: true, index: slot });
        expect(answers.length).toBeLessThanOrEqual(maxComparisons(size));
      }
    }
  });

  it('building a list one book at a time recovers a random true order', () => {
    const random = mulberry32(42);
    for (let run = 0; run < 25; run++) {
      const truth = Array.from({ length: 1 + Math.floor(random() * 120) }, () => random());
      const list: number[] = [];
      for (const value of truth) {
        const view = resolve(list.length, truthfulAnswers(list, value));
        if (!view.done) throw new Error('unfinished');
        list.splice(view.index, 0, value);
      }
      expect(list).toEqual([...truth].sort((a, b) => b - a));
    }
  });

  it('stays within the comparison bound for large buckets', () => {
    const random = mulberry32(7);
    for (const size of [10, 100, 1000, 4095, 4096]) {
      const bucket = Array.from({ length: size }, (_, i) => size - i);
      for (let n = 0; n < 50; n++) {
        const answers = truthfulAnswers(bucket, random() * (size + 1));
        expect(answers.length).toBeLessThanOrEqual(maxComparisons(size));
      }
    }
  });
});

describe('maxComparisons', () => {
  it('matches the plan: 10 books → 4, 100 → 7, 1,000 → 10', () => {
    expect(maxComparisons(0)).toBe(0);
    expect(maxComparisons(1)).toBe(1);
    expect(maxComparisons(10)).toBe(4);
    expect(maxComparisons(100)).toBe(7);
    expect(maxComparisons(1000)).toBe(10);
  });
});

describe('replayAnswers', () => {
  const bucket = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

  it('replays every answer when the bucket is unchanged', () => {
    const answers: Answer[] = ['worse', 'better', 'worse'];
    const known = new Map(
      comparisonsFor(bucket, answers).map((c, i) => [c.opponentWorkId, answers[i] as Answer]),
    );
    expect(replayAnswers(bucket, known)).toEqual(answers);
  });

  it('stops at the first book it has no answer for', () => {
    // The first answer was about "d" (the middle). Two books added above shift the middle to "c",
    // which the user was never asked about.
    const known = new Map<string, Answer>([['d', 'worse']]);
    expect(replayAnswers(['n1', 'n2', ...bucket], known)).toEqual([]);
    expect(replayAnswers(bucket, known)).toEqual(['worse']);
  });

  it('reuses answers that still apply after the list changed', () => {
    const known = new Map<string, Answer>([
      ['d', 'worse'],
      ['f', 'better'],
      ['e', 'better'],
    ]);
    // "c" was removed: the middle of a b d e f g is "e" (better), then "b", which is unknown.
    const changed = ['a', 'b', 'd', 'e', 'f', 'g'];
    expect(replayAnswers(changed, known)).toEqual(['better']);
  });
});

describe('comparisonsFor', () => {
  it('pairs each answer with the book it was about', () => {
    expect(comparisonsFor(['a', 'b', 'c'], ['worse', 'too_close'])).toEqual([
      { opponentWorkId: 'b', outcome: 'opponent_better' },
      { opponentWorkId: 'c', outcome: 'too_close' },
    ]);
    expect(comparisonsFor(['a', 'b', 'c'], ['better', 'better'])).toEqual([
      { opponentWorkId: 'b', outcome: 'subject_better' },
      { opponentWorkId: 'a', outcome: 'subject_better' },
    ]);
  });
});
