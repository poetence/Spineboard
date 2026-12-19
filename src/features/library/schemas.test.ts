import { logReadSchema, setShelfSchema } from '@shared/schemas/library';

const workId = '6f1c2b1e-8f5a-4b9e-9c51-3d2f8f1a7b10';

function issuePaths(input: unknown): string[] {
  const result = logReadSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((i) => String(i.path[0]));
}

describe('logReadSchema', () => {
  it('accepts a finished read with a half-star rating', () => {
    expect(
      issuePaths({
        workId,
        status: 'finished',
        startedOn: '2026-11-01',
        finishedOn: '2026-12-01',
        rating: 4.5,
        review: 'Lovely.',
        hasSpoilers: false,
      }),
    ).toEqual([]);
  });

  it('only allows half-star steps between 0.5 and 5', () => {
    expect(issuePaths({ workId, status: 'finished', rating: 4.25 })).toEqual(['rating']);
    expect(issuePaths({ workId, status: 'finished', rating: 0 })).toEqual(['rating']);
    expect(issuePaths({ workId, status: 'finished', rating: 5.5 })).toEqual(['rating']);
  });

  it('keeps in-progress reads unfinished and unrated', () => {
    expect(
      issuePaths({ workId, status: 'in_progress', finishedOn: '2026-12-01', rating: 3 }),
    ).toEqual(['finishedOn', 'rating']);
  });

  it('rejects a finish before the start and impossible dates', () => {
    expect(
      issuePaths({ workId, status: 'finished', startedOn: '2026-12-02', finishedOn: '2026-12-01' }),
    ).toEqual(['finishedOn']);
    expect(issuePaths({ workId, status: 'finished', finishedOn: '2026-02-30' })).toEqual([
      'finishedOn',
    ]);
  });

  it('rejects unknown fields', () => {
    expect(issuePaths({ workId, status: 'finished', userId: workId })).not.toEqual([]);
  });
});

describe('setShelfSchema', () => {
  it('accepts a shelf or null (take it off)', () => {
    expect(setShelfSchema.safeParse({ workId, status: 'want_to_read' }).success).toBe(true);
    expect(setShelfSchema.safeParse({ workId, status: null }).success).toBe(true);
    expect(setShelfSchema.safeParse({ workId, status: 'favourites' }).success).toBe(false);
  });
});
