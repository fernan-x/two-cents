import { sql } from 'drizzle-orm';
import { changeStatus, travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habits, reviewBody } from '../support/habits';
import {
  addLine,
  monthUrl,
  personal,
  seedHousehold,
  type Household,
} from '../support/planning';
import {
  NOV,
  recordTxn,
  seedNovemberLines,
  txnBody,
} from '../support/tracking';
import { as, type TestUser } from '../support/users';

const DEC = '2026-12-01';

/** US2: the review closes the month, all or nothing (FR-012 to FR-017). */
describe('monthly review', () => {
  let e2e: E2eApp;
  let h: Household;
  let series: Record<string, string>;
  const post = (body: object, user: TestUser = h.maelle, start = NOV) =>
    as(e2e, user).post(monthUrl(h, start, '/review'), body);
  const body = (adjustments: object[] = [], user = h.maelle) =>
    reviewBody(e2e, h, user, NOV, DEC, adjustments);
  const change = (
    label: string,
    totalMinor: string,
    scope = 'from_this_month_on',
  ) => ({ seriesId: series[label], totalMinor, scope });
  const month = async (start: string, user = h.fabien) =>
    (await as(e2e, user).get(monthUrl(h, start))).body;
  const amount = async (label: string) =>
    (await month(DEC)).lines.find((l: { label: string }) => l.label === label);

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await seedNovemberLines(e2e, h);
    const seen = await as(e2e, h.maelle).get(monthUrl(h, NOV));
    series = Object.fromEntries(
      seen.body.lines.map((l: { label: string; seriesId: string }) => [
        l.label,
        l.seriesId,
      ]),
    );
    await changeStatus(e2e, h, NOV, 'activate');
    await travel(e2e, '2026-11-28T10:00:00Z', h.fabien, h.maelle, h.victor);
  });

  it('creates next month with the new amounts, closes, and gives the badge', async () => {
    expect((await habits(e2e, h, h.maelle)).review).toEqual({
      monthStart: NOV,
      monthEnd: '2026-11-30',
    });
    const res = await post(await body([change('Courses', '45001')]));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ review: null, reviewedMonths: [NOV] });
    expect((await month(NOV)).month.status).toBe('closed');
    const courses = await amount('Courses');
    // 100 / 300 € kept as proportions, to the cent.
    expect(courses.totalMinor).toBe('45001');
    expect(
      Object.fromEntries(
        courses.shares.map(
          (s: { membershipId: string; amountMinor: string }) => [
            s.membershipId,
            s.amountMinor,
          ],
        ),
      ),
    ).toEqual({ [h.m]: '11250', [h.f]: '33751' });
    expect((await amount('Loyer')).totalMinor).toBe('95000');
  });

  it('closes without creating next month when nothing is adjusted', async () => {
    expect((await post(await body())).status).toBe(200);
    expect((await as(e2e, h.fabien).get(monthUrl(h, DEC))).status).toBe(404);
  });

  it('edits a next month that already exists, for that month only when asked', async () => {
    await as(e2e, h.fabien).post(`/v1/budgets/${h.budgetId}/months`, {
      periodStart: DEC,
      source: { kind: 'previous' },
    });
    const res = await post(
      await body([change('Courses', '50000', 'this_month_only')]),
    );
    expect(res.status).toBe(200);
    expect(await amount('Courses')).toMatchObject({
      totalMinor: '50000',
      isException: true,
      usualTotalMinor: '40000',
    });
  });

  it('applies nothing when one adjustment is refused', async () => {
    for (const [bad, status] of [
      [change('Psy', '1000'), 404], // private, even for its owner
      [change('Maison', '1000'), 404], // one-off, not copied
      [change('Courses', '99999999999'), 400],
    ] as const) {
      const res = await post(await body([change('Loyer', '96000'), bad]));
      expect([bad, res.status]).toEqual([bad, status]);
      expect((await month(NOV)).month.status).toBe('active');
      expect((await as(e2e, h.fabien).get(monthUrl(h, DEC))).status).toBe(404);
    }
    const { rows } = await e2e.db.execute(sql`SELECT * FROM month_review`);
    expect(rows).toEqual([]);
  });

  it('refuses figures that changed meanwhile, in this month or the next', async () => {
    const seen = await body();
    await recordTxn(e2e, h, h.fabien, txnBody());
    expect((await post(seen)).body.error).toBe('STALE_STATE');

    const before = await body([change('Loyer', '96000')]);
    await as(e2e, h.fabien).post(`/v1/budgets/${h.budgetId}/months`, {
      periodStart: DEC,
      source: { kind: 'previous' },
    });
    // The tag may not move, but December now exists.
    const stale = { ...before, tag: (await body()).tag };
    expect((await post(stale)).body.error).toBe('STALE_STATE');
    expect((await month(NOV)).month.status).toBe('active');
  });

  it('is won once when both confirm together', async () => {
    const [mine, his] = [await body(), await body([], h.fabien)];
    const results = await Promise.all([post(mine), post(his, h.fabien)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.error).toBe(
      'MONTH_CLOSED',
    );
  });

  it('opens 3 days before the end, never for a Draft month or a Viewer', async () => {
    expect((await post(await body([], h.victor), h.victor)).status).toBe(403);
    await travel(e2e, '2026-11-26T10:00:00Z', h.maelle);
    expect((await habits(e2e, h, h.maelle)).review).toBeNull();
    expect((await post(await body())).body.error).toBe('REVIEW_NOT_AVAILABLE');
    await e2e.db.execute(sql`UPDATE budget_month SET status = 'draft'`);
    await travel(e2e, '2026-12-05T10:00:00Z', h.maelle);
    expect((await post(await body())).body.error).toBe('REVIEW_NOT_AVAILABLE');
  });

  it('keeps one badge through a reopening, and gives none for a plain closing', async () => {
    await post(await body());
    await changeStatus(e2e, h, NOV, 'reopen');
    expect((await habits(e2e, h, h.fabien)).reviewedMonths).toEqual([]);
    expect((await post(await body())).body.reviewedMonths).toEqual([NOV]);

    await e2e.db.execute(sql`DELETE FROM month_review`);
    await changeStatus(e2e, h, NOV, 'reopen', 'close');
    expect((await habits(e2e, h, h.fabien)).reviewedMonths).toEqual([]);
  });

  it('lets a member adjust their own personal line', async () => {
    const detail = await addLine(
      e2e,
      h,
      h.maelle,
      NOV,
      personal(h.m, 'Yoga', '3000'),
    );
    series.Yoga = detail.lines.find(
      (l: { label: string }) => l.label === 'Yoga',
    ).seriesId;
    expect((await post(await body([change('Yoga', '3500')]))).status).toBe(200);
    expect((await amount('Yoga')).totalMinor).toBe('3500');
  });

  it("adjusts someone else's personal line, never a private one (spec 008)", async () => {
    for (const [label, isPrivate] of [
      ['Yoga', false],
      ['Psy', true],
    ] as const) {
      const detail = await addLine(e2e, h, h.maelle, NOV, {
        ...personal(h.m, label, '3000'),
        isPrivate,
      });
      series[label] = detail.lines.find(
        (l: { label: string }) => l.label === label,
      ).seriesId;
    }
    const review = async (adjustment: object) =>
      post(await body([adjustment], h.fabien), h.fabien);
    expect((await review(change('Psy', '3500'))).status).toBe(404);
    expect((await review(change('Yoga', '3500'))).status).toBe(200);
    expect((await amount('Yoga')).totalMinor).toBe('3500');
  });
});
