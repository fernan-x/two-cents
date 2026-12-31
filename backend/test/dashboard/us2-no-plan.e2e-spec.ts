import { DashboardResponse } from '@two-cents/shared/contracts';
import { dashboard, travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  addIncome,
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  type Household,
} from '../support/planning';
import { as } from '../support/users';

const DEC = '2026-12-01';

/** US2: a month without a plan is an invitation to create it. */
describe('dashboard without a plan', () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await travel(e2e, '2026-12-01T10:00:00Z', h.fabien, h.maelle, h.victor);
  });

  const octobre = async () => {
    await createMonth(e2e, h, '2026-10-01');
    await addLine(e2e, h, h.fabien, '2026-10-01', personal(h.f, 'Gym', '3000'));
  };
  const create = (user = h.fabien) =>
    as(e2e, user).post(`/v1/budgets/${h.budgetId}/months`, {
      periodStart: DEC,
      source: {
        kind: 'month',
        monthStart: '2026-10-01',
        includeOneOff: false,
      },
    });

  it('offers the latest earlier month that has lines, even when one was skipped', async () => {
    await octobre();
    // November exists but holds nothing to copy.
    await createMonth(e2e, h, '2026-11-01');
    const d = await dashboard(e2e, h, h.maelle, DEC);
    expect(DashboardResponse.parse(d)).toEqual(d);
    expect(d).toMatchObject({
      state: 'no_plan',
      monthStart: DEC,
      monthEnd: '2026-12-31',
      invite: { copyFrom: '2026-10-01', canCreate: true },
    });
  });

  it('offers no source without an earlier month, and no creation to a Viewer', async () => {
    expect((await dashboard(e2e, h, h.fabien, DEC)).invite).toEqual({
      copyFrom: null,
      canCreate: true,
    });
    expect((await dashboard(e2e, h, h.victor, DEC)).invite.canCreate).toBe(
      false,
    );
  });

  it('refreshes once the partner creates the month', async () => {
    await octobre();
    const url = monthUrl(h, DEC, '/dashboard');
    const { etag } = (await as(e2e, h.fabien).get(url)).headers;
    const poll = () => as(e2e, h.fabien).get(url).set('If-None-Match', etag);
    expect((await poll()).status).toBe(304);
    expect((await create(h.maelle)).status).toBe(201);
    expect((await poll()).body.state).toBe('ready');
  });

  it('invites to fill a month made only by an income, and keeps the income', async () => {
    await octobre();
    await createMonth(e2e, h, DEC);
    await addIncome(e2e, h, h.maelle, DEC, '210000');
    const before = await dashboard(e2e, h, h.fabien, DEC);
    expect(before).toMatchObject({
      state: 'ready',
      planInvite: { copyFrom: '2026-10-01', canCreate: true },
      household: { countedIncomeMinor: '210000' },
    });
    expect((await create()).status).toBe(201);
    expect(await dashboard(e2e, h, h.fabien, DEC)).toMatchObject({
      planInvite: null,
      household: { countedIncomeMinor: '210000', plannedMinor: '3000' },
    });
  });

  it('creates one month when both tap at the same time', async () => {
    await octobre();
    const results = await Promise.all([create(h.fabien), create(h.maelle)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.error).toBe(
      'MONTH_EXISTS',
    );
  });
});
