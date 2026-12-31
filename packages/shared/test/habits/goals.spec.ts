import fc from 'fast-check';
import { goalCelebration, goalFigures } from '../../src/domain';

describe('goalFigures (FR-031)', () => {
  it('adds the starting amount and what was saved, to the cent', () => {
    expect(goalFigures({ target: 100000n, starting: 0n, contributed: 25000n })).toEqual({ saved: 25000n, permille: 250, milestone: 25 });
    expect(goalFigures({ target: 100000n, starting: 24999n, contributed: 0n })).toEqual({ saved: 24999n, permille: 249, milestone: 0 });
    expect(goalFigures({ target: 100000n, starting: 10000n, contributed: -20000n })).toEqual({ saved: -10000n, permille: 0, milestone: 0 });
    expect(goalFigures({ target: 100n, starting: 0n, contributed: 250n })).toEqual({ saved: 250n, permille: 2500, milestone: 100 });
  });

  it('never announces a milestone before it is reached (1 000 runs)', () => {
    const amount = fc.bigInt({ min: 0n, max: 100_000_000n });
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: 100_000_000n }), amount, fc.bigInt({ min: -100_000_000n, max: 100_000_000n }), (target, starting, contributed) => {
        const f = goalFigures({ target, starting, contributed });
        expect(f.saved).toBe(starting + contributed);
        const reached = [25, 50, 75, 100].filter((m) => f.saved * 100n >= target * BigInt(m));
        expect(f.milestone).toBe(reached.at(-1) ?? 0);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('goalCelebration (FR-032)', () => {
  it('celebrates only the highest passed, once', () => {
    expect(goalCelebration({ milestone: 50, startedAt: 0, seen: [] })).toBe(50);
    expect(goalCelebration({ milestone: 50, startedAt: 0, seen: [50] })).toBeNull();
    // Down to 30 %, then up again: 25 and 50 are behind.
    expect(goalCelebration({ milestone: 25, startedAt: 0, seen: [50] })).toBeNull();
    expect(goalCelebration({ milestone: 75, startedAt: 0, seen: [50] })).toBe(75);
  });

  it('does not celebrate what was saved before the goal was created', () => {
    expect(goalCelebration({ milestone: 50, startedAt: 50, seen: [] })).toBeNull();
    expect(goalCelebration({ milestone: 0, startedAt: 0, seen: [] })).toBeNull();
  });
});
