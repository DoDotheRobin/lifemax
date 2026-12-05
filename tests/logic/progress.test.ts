import { describe, it, expect } from 'vitest';
import { lastSetsFor, prefillSets, weightSeries, runSeries, stagnationHint, strengthSeries, isStronger } from '../../src/logic/progress';
import type { Workout } from '../../src/model/types';

function w(id: string, startedAt: string, finished: boolean, exercises: Workout['exercises'], runs: Workout['runs'] = []): Workout {
  return { id, startedAt, finishedAt: finished ? startedAt : null, templateId: null, exercises, runs };
}

describe('lastSetsFor', () => {
  it('returns null for an exercise never done', () => {
    expect(lastSetsFor('x', [])).toBeNull();
    const ws = [w('1', '2026-01-01T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 50 }] }])];
    expect(lastSetsFor('x', ws)).toBeNull();
  });
  it('ignores the open (unfinished) workout', () => {
    const ws = [
      w('1', '2026-01-01T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 50 }] }]),
      w('2', '2026-01-08T10:00:00Z', false, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 99 }] }]),
    ];
    expect(lastSetsFor('a', ws)).toEqual([{ reps: 5, weightKg: 50 }]);
  });
  it('picks the newest finished workout regardless of array order', () => {
    const ws = [
      w('2', '2026-01-08T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 6, weightKg: 55 }] }]),
      w('1', '2026-01-01T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 50 }] }]),
    ];
    expect(lastSetsFor('a', ws)).toEqual([{ reps: 6, weightKg: 55 }]);
  });
  it('skips workouts where the exercise has no sets', () => {
    const ws = [
      w('1', '2026-01-01T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 50 }] }]),
      w('2', '2026-01-08T10:00:00Z', true, [{ exerciseId: 'a', sets: [] }]),
    ];
    expect(lastSetsFor('a', ws)).toEqual([{ reps: 5, weightKg: 50 }]);
  });
});

describe('prefillSets', () => {
  it('defaults for weight without history', () => {
    expect(prefillSets('weight', null)).toEqual([
      { reps: 10, weightKg: 20 }, { reps: 10, weightKg: 20 }, { reps: 10, weightKg: 20 },
    ]);
  });
  it('defaults for bodyweight without history', () => {
    expect(prefillSets('bodyweight', null)).toEqual([
      { reps: 10, weightKg: null }, { reps: 10, weightKg: null }, { reps: 10, weightKg: null },
    ]);
  });
  it('copies last sets without sharing objects', () => {
    const last = [{ reps: 8, weightKg: 60 }, { reps: 7, weightKg: 60 }];
    const result = prefillSets('weight', last);
    expect(result).toEqual(last);
    result[0].reps = 99;
    expect(last[0].reps).toBe(8);
  });
  it('drops the "done" flag so prefilled sets start not done', () => {
    const last = [{ reps: 8, weightKg: 60, done: true }, { reps: 7, weightKg: null, done: true }];
    const result = prefillSets('weight', last);
    expect(result).toEqual([{ reps: 8, weightKg: 60 }, { reps: 7, weightKg: null }]);
    for (const s of result) expect('done' in s).toBe(false);
  });
});

describe('weightSeries', () => {
  const ws = [
    w('2', '2026-01-08T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 52.5 }, { reps: 5, weightKg: 50 }] }]),
    w('1', '2026-01-01T10:00:00Z', true, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 50 }] }]),
    w('3', '2026-01-15T10:00:00Z', false, [{ exerciseId: 'a', sets: [{ reps: 5, weightKg: 80 }] }]),
    w('4', '2026-01-02T10:00:00Z', true, [{ exerciseId: 'b', sets: [{ reps: 12, weightKg: null }, { reps: 15, weightKg: null }] }]),
  ];
  it('gives max weight per finished workout, oldest first', () => {
    expect(weightSeries('a', ws)).toEqual([
      { date: '2026-01-01T10:00:00Z', value: 50 },
      { date: '2026-01-08T10:00:00Z', value: 52.5 },
    ]);
  });
  it('uses max reps for bodyweight', () => {
    expect(weightSeries('b', ws)).toEqual([{ date: '2026-01-02T10:00:00Z', value: 15 }]);
  });
});

describe('runSeries', () => {
  it('returns runs with pace, oldest first, skipping zero distance and open workouts', () => {
    const ws = [
      w('2', '2026-01-08T10:00:00Z', true, [], [{ exerciseId: 'r', distanceKm: 5, durationSec: 1500 }, { exerciseId: 'r', distanceKm: 0, durationSec: 60 }]),
      w('1', '2026-01-01T10:00:00Z', true, [], [{ exerciseId: 'r', distanceKm: 4, durationSec: 1320 }]),
      w('3', '2026-01-09T10:00:00Z', false, [], [{ exerciseId: 'r', distanceKm: 9, durationSec: 100 }]),
    ];
    expect(runSeries('r', ws)).toEqual([
      { date: '2026-01-01T10:00:00Z', distanceKm: 4, durationSec: 1320, paceSecPerKm: 330 },
      { date: '2026-01-08T10:00:00Z', distanceKm: 5, durationSec: 1500, paceSecPerKm: 300 },
    ]);
  });
});

describe('stagnationHint', () => {
  const s = (date: string, value: number) => ({ date, value });
  const today = new Date('2026-02-01T12:00:00Z');

  it('returns null with fewer than 3 workouts', () => {
    expect(stagnationHint([], today)).toBeNull();
    expect(stagnationHint([s('2026-01-01T10:00:00Z', 50), s('2026-01-08T10:00:00Z', 50)], today)).toBeNull();
  });
  it('returns "Neuer Bestwert" when last value beats all previous', () => {
    const series = [s('2026-01-01T10:00:00Z', 50), s('2026-01-08T10:00:00Z', 50), s('2026-01-15T10:00:00Z', 52.5)];
    expect(stagnationHint(series, today)).toBe('Neuer Bestwert');
  });
  it('returns "Seit N Wochen gleich" for a plateau of >=3 entries over >=3 weeks', () => {
    const series = [s('2026-01-01T10:00:00Z', 50), s('2026-01-08T10:00:00Z', 50), s('2026-01-15T10:00:00Z', 50)];
    // 31 days since 2026-01-01 -> 4 weeks
    expect(stagnationHint(series, today)).toBe('Seit 4 Wochen gleich');
    expect(stagnationHint(series, new Date('2026-01-22T10:00:00Z'))).toBe('Seit 3 Wochen gleich');
  });
  it('plateau start is the first element of the suffix whose max equals its first', () => {
    const series = [s('2025-12-01T10:00:00Z', 40), s('2026-01-01T10:00:00Z', 50), s('2026-01-08T10:00:00Z', 50), s('2026-01-15T10:00:00Z', 48)];
    expect(stagnationHint(series, today)).toBe('Seit 4 Wochen gleich');
  });
  it('returns null when plateau is too short in entries', () => {
    const series = [s('2026-01-01T10:00:00Z', 40), s('2026-01-02T10:00:00Z', 50), s('2026-01-03T10:00:00Z', 60), s('2026-01-04T10:00:00Z', 55)];
    expect(stagnationHint(series, today)).toBeNull();
  });
  it('returns null when plateau is too short in time', () => {
    const series = [s('2026-01-20T10:00:00Z', 50), s('2026-01-22T10:00:00Z', 50), s('2026-01-25T10:00:00Z', 50)];
    expect(stagnationHint(series, today)).toBeNull();
  });
  it('never uses guilt words', () => {
    const series = [s('2026-01-01T10:00:00Z', 50), s('2026-01-08T10:00:00Z', 50), s('2026-01-15T10:00:00Z', 50)];
    const texts = [stagnationHint(series, today), 'Neuer Bestwert'];
    for (const t of texts) expect(t).not.toMatch(/\b(nur|leider|versagt)\b/i);
  });
});

describe('prefillSets with start values', () => {
  it('uses start values when there is no last', () => {
    expect(prefillSets('weight', null, { sets: 4, reps: 8, weightKg: 40 })).toEqual(
      Array.from({ length: 4 }, () => ({ reps: 8, weightKg: 40 })),
    );
  });
  it('last wins over start', () => {
    expect(prefillSets('weight', [{ reps: 5, weightKg: 50 }], { sets: 4, reps: 8, weightKg: 40 })).toEqual([
      { reps: 5, weightKg: 50 },
    ]);
  });
  it('bodyweight always has null weight', () => {
    expect(prefillSets('bodyweight', null, { sets: 2, reps: 15, weightKg: 40 })).toEqual([
      { reps: 15, weightKg: null },
      { reps: 15, weightKg: null },
    ]);
  });
});

describe('strengthSeries', () => {
  const ex = (sets: { reps: number; weightKg: number | null }[]) => [{ exerciseId: 'a', sets }];
  it('computes top, reps at top, totals and score', () => {
    const ws = [
      w('1', '2026-01-01T10:00:00Z', true, ex([{ reps: 8, weightKg: 60 }, { reps: 6, weightKg: 60 }, { reps: 10, weightKg: 50 }])),
    ];
    expect(strengthSeries('a', ws)).toEqual([
      { date: '2026-01-01T10:00:00Z', topKg: 60, repsAtTop: 8, totalKg: 1340, totalReps: 24, score: 60008 },
    ]);
  });
  it('handles bodyweight', () => {
    const ws = [w('1', '2026-01-01T10:00:00Z', true, ex([{ reps: 12, weightKg: null }, { reps: 10, weightKg: null }]))];
    expect(strengthSeries('a', ws)[0]).toMatchObject({ topKg: null, repsAtTop: 12, totalReps: 22, totalKg: 0, score: 12 });
  });
  it('ignores unfinished workouts and sorts oldest first', () => {
    const ws = [
      w('2', '2026-01-08T10:00:00Z', true, ex([{ reps: 5, weightKg: 70 }])),
      w('3', '2026-01-15T10:00:00Z', false, ex([{ reps: 5, weightKg: 99 }])),
      w('1', '2026-01-01T10:00:00Z', true, ex([{ reps: 5, weightKg: 60 }])),
    ];
    expect(strengthSeries('a', ws).map((p) => p.topKg)).toEqual([60, 70]);
  });
  it('treats 0 kg normally without NaN', () => {
    const ws = [w('1', '2026-01-01T10:00:00Z', true, ex([{ reps: 10, weightKg: 0 }]))];
    const p = strengthSeries('a', ws)[0];
    expect(p).toMatchObject({ topKg: 0, repsAtTop: 10, score: 10, totalKg: 0 });
    expect(Object.values(p).every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true);
  });
});

describe('isStronger', () => {
  const s = (reps: number, weightKg: number | null) => [{ reps, weightKg }];
  it('applies the comparison rule', () => {
    expect(isStronger(s(8, 60), s(6, 60))).toBe(true);
    expect(isStronger(s(5, 62.5), s(8, 60))).toBe(true);
    expect(isStronger(s(6, 60), s(8, 60))).toBe(false);
    expect(isStronger(s(12, 57.5), s(6, 60))).toBe(false);
    expect(isStronger(s(12, null), s(10, null))).toBe(true);
  });
});

describe('stagnationHint with strength score', () => {
  it('reports a new best when only reps rise at the same weight', () => {
    const ex = (reps: number) => [{ exerciseId: 'a', sets: [{ reps, weightKg: 60 }] }];
    const ws = [
      w('1', '2026-01-01T10:00:00Z', true, ex(6)),
      w('2', '2026-01-08T10:00:00Z', true, ex(6)),
      w('3', '2026-01-15T10:00:00Z', true, ex(8)),
    ];
    const series = strengthSeries('a', ws).map((p) => ({ date: p.date, value: p.score }));
    expect(stagnationHint(series, new Date('2026-01-16T10:00:00Z'))).toBe('Neuer Bestwert');
  });
});
