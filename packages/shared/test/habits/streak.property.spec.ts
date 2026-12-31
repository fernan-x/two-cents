import fc from 'fast-check';
import { addDays, computeStreak } from '../../src/domain';

const START = '2026-01-01'; // a Thursday

/** Independent oracle: tries every start day and replays the week passes from the whole history. */
function oracle(days: Set<string>, today: string) {
  const weekOf = (d: string) => Math.floor((Date.parse(d) / 86_400_000 + 3) / 7);
  const passes = new Map<number, string>();
  const runs: string[][] = [[]];
  for (let d = START; d <= today; d = addDays(d, 1)) {
    const run = runs[runs.length - 1];
    if (days.has(d)) run.push(d);
    else if (d === today || run.length === 0) continue;
    else if (!passes.has(weekOf(d))) passes.set(weekOf(d), d);
    else runs.push([]);
  }
  return {
    current: runs[runs.length - 1].length,
    best: Math.max(...runs.map((r) => r.length)),
    checkedInToday: days.has(today),
    passUsedOn: passes.get(weekOf(today)) ?? null,
  };
}

const offsets = fc.array(fc.integer({ min: 0, max: 60 }), { maxLength: 60 });

describe('streak properties (SC-006)', () => {
  it('equals an independent recomputation', () => {
    fc.assert(
      fc.property(offsets, fc.integer({ min: 0, max: 60 }), (o, t) => {
        const days = o.map((n) => addDays(START, n));
        const today = addDays(START, t);
        expect(computeStreak(days, today)).toEqual(oracle(new Set(days), today));
      }),
      { numRuns: 2000 },
    );
  });

  it('depends only on the entries that remain after any creations and deletions', () => {
    const op = fc.record({ id: fc.integer({ min: 0, max: 15 }), day: fc.integer({ min: 0, max: 40 }), del: fc.boolean() });
    fc.assert(
      fc.property(fc.array(op, { maxLength: 80 }), (ops) => {
        const live = new Map<number, string>();
        for (const x of ops) {
          if (x.del) live.delete(x.id);
          else live.set(x.id, addDays(START, x.day));
        }
        const today = addDays(START, 40);
        expect(computeStreak([...live.values()], today)).toEqual(oracle(new Set(live.values()), today));
      }),
      { numRuns: 1000 },
    );
  });
});
