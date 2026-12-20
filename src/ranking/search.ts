// Binary insertion of a new book into a bucket ordered best → worst (docs/PLAN.md §4.1).
//
// The search is a pure function of the bucket size and the answers given so far, so undo is
// "drop the last answer" and a restart after a conflict is "replay the answers we still can".

// How the new book compares with the pivot book.
export type Answer = 'better' | 'worse' | 'too_close';

export type SearchView =
  | { done: false; pivot: number; lo: number; hi: number; asked: number }
  | { done: true; index: number; asked: number };

// The new book's final index lies in [lo, hi] (hi = size means "after the last book").
// Each answer narrows the range; "too close" places the book directly above the pivot.
export function resolve(size: number, answers: readonly Answer[]): SearchView {
  if (!Number.isInteger(size) || size < 0) throw new RangeError(`bad bucket size ${size}`);
  let lo = 0;
  let hi = size;
  for (let asked = 0; asked < answers.length; asked++) {
    if (lo >= hi) throw new RangeError('more answers than the search needs');
    const pivot = pivotBetween(lo, hi);
    const answer = answers[asked];
    if (answer === 'too_close') {
      if (asked !== answers.length - 1) throw new RangeError('answers after "too close"');
      return { done: true, index: pivot, asked: asked + 1 };
    }
    if (answer === 'better') hi = pivot;
    else lo = pivot + 1;
  }
  if (lo >= hi) return { done: true, index: lo, asked: answers.length };
  return { done: false, pivot: pivotBetween(lo, hi), lo, hi, asked: answers.length };
}

// The middle book of the open range. For lo < hi this is always a real book (< hi).
function pivotBetween(lo: number, hi: number): number {
  return Math.floor((lo + hi) / 2);
}

// The most comparisons a bucket of `size` books can take: ⌈log₂(size + 1)⌉.
export function maxComparisons(size: number): number {
  return size <= 0 ? 0 : Math.ceil(Math.log2(size + 1));
}

// After a conflict (another device changed the list), re-run the search against the new
// bucket, reusing every answer the user already gave about a book that's still there. Stops at
// the first pivot we have no answer for, so the user is only asked what we don't know.
export function replayAnswers(
  bucket: readonly string[],
  known: ReadonlyMap<string, Answer>,
): Answer[] {
  const answers: Answer[] = [];
  for (;;) {
    const view = resolve(bucket.length, answers);
    if (view.done) return answers;
    const answer = known.get(bucket[view.pivot] as string);
    if (!answer) return answers;
    answers.push(answer);
  }
}

// The comparison log the server stores (subject = the new book).
export type ComparisonOutcome = 'subject_better' | 'opponent_better' | 'too_close';

export function outcomeFor(answer: Answer): ComparisonOutcome {
  if (answer === 'better') return 'subject_better';
  if (answer === 'worse') return 'opponent_better';
  return 'too_close';
}

// Pairs each answer with the book it was about, for the comparison log.
export function comparisonsFor(
  bucket: readonly string[],
  answers: readonly Answer[],
): { opponentWorkId: string; outcome: ComparisonOutcome }[] {
  return answers.map((answer, i) => {
    const view = resolve(bucket.length, answers.slice(0, i));
    if (view.done) throw new RangeError('more answers than the search needs');
    return { opponentWorkId: bucket[view.pivot] as string, outcome: outcomeFor(answer) };
  });
}
