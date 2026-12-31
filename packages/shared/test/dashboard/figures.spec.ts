import { computeFigures } from '../../src/domain/dashboard/figures';
import { hidePrivate } from '../../src/domain/dashboard/private';
import { FABIEN, MAELLE, november, on, tx, withLine } from '../fixtures/novembre-2026-dashboard';

const of = (f: ReturnType<typeof computeFigures>, id: string) => f.members.find((m) => m.membershipId === id)!;

describe('dashboard figures (R1)', () => {
  it('Novembre 2026 with 50,00 € unassigned (US1 independent test)', () => {
    const f = computeFigures(november({ txns: [tx({ id: 'a', amount: 5000n })] }));
    expect(f.household).toMatchObject({
      countedIncome: 499000n,
      otherIncome: 16000n,
      planned: 483868n,
      spent: 5000n,
      leftOver: 10132n,
      notTrackedCount: 20,
    });
    expect(of(f, MAELLE)).toMatchObject({ whatsLeft: -684n, overrun: true, transferPlanned: 186252n });
    expect(of(f, FABIEN)).toMatchObject({ whatsLeft: 15816n, overrun: false, transferPlanned: 224252n });
  });

  it('counts each line for the larger of planned and actual, never both', () => {
    const under = computeFigures(november({ txns: [on('line:Courses', 'a', 30000n)] }));
    expect(under.household.leftOver).toBe(15132n);
    const over = computeFigures(november({ txns: [on('line:Courses', 'a', 42000n)] }));
    expect(over.household.leftOver).toBe(13132n);
  });

  it('a Closed month uses actual when tracked and planned otherwise', () => {
    const f = computeFigures(november({ status: 'closed', txns: [on('line:Courses', 'a', 30000n), tx({ id: 'b', amount: 1000n })] }));
    expect(f.household.leftOver).toBe(15132n + 10000n - 1000n);
  });

  it('keeps refunds and a negative actual as they are', () => {
    const f = computeFigures(november({ txns: [on('line:Courses', 'a', -2500n)] }));
    expect(f.household.spent).toBe(-2500n);
    expect(f.household.leftOver).toBe(15132n);
    const closed = computeFigures(november({ status: 'closed', txns: [on('line:Courses', 'a', -2500n)] }));
    expect(closed.household.leftOver).toBe(15132n + 40000n + 2500n);
  });

  it('personal spending: own personal expense lines plus personal unassigned payments', () => {
    const byMaelle = { payer: { kind: 'member', membershipId: MAELLE }, method: 'personal_card' } as const;
    const f = computeFigures(
      november({
        txns: [
          on('line:Psy:maelle', 'a', 6500n, byMaelle),
          on('line:Livret A:maelle', 'savings', 2692n, byMaelle),
          on('line:Courses', 'shared-line', 1000n, byMaelle),
          tx({ id: 'mine', amount: 700n, ...byMaelle }),
          tx({ id: 'shared', amount: 900n, isShared: true, ...byMaelle }),
          tx({ id: 'joint', amount: 300n }),
        ],
      }),
    );
    expect(of(f, MAELLE).personalSpent).toBe(7200n);
    expect(of(f, FABIEN).personalSpent).toBe(0n);
  });

  it('splits what was saved on a shared line by its planned shares, sign kept', () => {
    const f = computeFigures(november({ txns: [on('line:Épargne commune', 'a', 10001n)] }));
    expect([of(f, MAELLE).saved, of(f, FABIEN).saved]).toEqual([5001n, 5000n]);
    expect(f.household.saved).toBe(10001n);
    const refund = computeFigures(november({ txns: [on('line:Épargne commune', 'a', -10001n)] }));
    expect([of(refund, MAELLE).saved, of(refund, FABIEN).saved]).toEqual([-5001n, -5000n]);
  });

  it('splits savings equally when every planned share is 0', () => {
    const lines = withLine('line:Épargne commune', { planned: 0n, shares: { [MAELLE]: 0n, [FABIEN]: 0n } });
    const f = computeFigures(november({ lines, txns: [on('line:Épargne commune', 'a', 1000n)] }));
    expect([of(f, MAELLE).saved, of(f, FABIEN).saved]).toEqual([500n, 500n]);
  });

  it('reports untracked savings lines instead of 0 saved, and rates per mille', () => {
    const f = computeFigures(november({ txns: [on('line:Livret A:maelle', 'a', 4990n)] }));
    expect(f.household).toMatchObject({ plannedSavings: 103692n, saved: 4990n, savedPermille: 10, savingsNotTrackedCount: 3 });
    expect(f.household.plannedSavingsPermille).toBe(208);
    expect(of(f, MAELLE).savingsNotTrackedCount).toBe(1);
  });

  it('no income: rates are null and nothing throws', () => {
    const f = computeFigures(november({ incomes: [] }));
    expect(f.household.countedIncome).toBe(0n);
    expect(f.household.plannedSavingsPermille).toBeNull();
    expect(f.household.savedPermille).toBeNull();
  });

  it("the partner's view of a private line gives the same household figures (R2)", () => {
    const input = november({
      lines: withLine('line:Psy:maelle', { isPrivate: true }),
      txns: [on('line:Psy:maelle', 'a', 9000n), tx({ id: 'b', amount: 5000n })],
    });
    const seen = hidePrivate(input, FABIEN);
    expect(seen.lines.some((l) => l.isPrivate)).toBe(false);
    expect(seen.txns.map((t) => t.id)).toEqual(['b']);
    expect(seen.privates).toEqual([
      expect.objectContaining({ membershipId: MAELLE, planned: 6000n, actual: 9000n, projected: 9000n, lineCount: 1, notTrackedCount: 0 }),
    ]);
    expect(computeFigures(seen)).toEqual(computeFigures(input));
    expect(hidePrivate(input, MAELLE)).toEqual(input);
  });
});
