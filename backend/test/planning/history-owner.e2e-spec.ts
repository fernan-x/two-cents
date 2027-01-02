import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addIncome,
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  shared,
  type Household,
} from '../support/planning';
import { as, type TestUser } from '../support/users';

const NOV = '2026-11-01';

/** Spec 008 FR-016: the history says whose item it was, unless the entry is hidden. */
describe('person concerned in the history', () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await createMonth(e2e, h, NOV);
  });

  it('is set for incomes and personal lines, null for shared and hidden ones', async () => {
    await addIncome(e2e, h, h.maelle, NOV, '200000');
    await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'Sport', '2990'));
    await addLine(e2e, h, h.maelle, NOV, {
      ...personal(h.m, 'Psy', '6000'),
      isPrivate: true,
    });
    await addLine(
      e2e,
      h,
      h.fabien,
      NOV,
      shared('recurring_shared', 'Loyer', { [h.f]: '100' }),
    );
    const owners = async (user: TestUser) =>
      (
        await as(e2e, user).get(monthUrl(h, NOV, '/history?all=true'))
      ).body.changes
        .filter((c: { entity: string }) => c.entity !== 'month')
        .map((c: any) => [
          c.entity,
          c.label,
          c.private,
          c.owner?.displayName ?? null,
        ])
        .reverse();
    expect(await owners(h.fabien)).toEqual([
      ['income', null, false, 'Maëlle'],
      ['line', 'Sport', false, 'Maëlle'],
      ['line', null, true, null],
      ['line', 'Loyer', false, null],
    ]);
    expect((await owners(h.maelle))[2]).toEqual([
      'line',
      'Psy',
      false,
      'Maëlle',
    ]);
  });
});
