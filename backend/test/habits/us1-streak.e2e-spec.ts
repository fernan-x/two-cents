import { sql } from 'drizzle-orm';
import { travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habits, habitsUrl, idMadeAt } from '../support/habits';
import {
  createMonth,
  seedHousehold,
  type Household,
} from '../support/planning';
import { NOV, putTxn, recordTxn, txnBody, txnUrl } from '../support/tracking';
import { as } from '../support/users';

/** US1: one shared streak, from what exists (FR-006 to FR-011). Monday 16 November 2026. */
describe('logging streak', () => {
  let e2e: E2eApp;
  let h: Household;
  const confirm = (day: string, user = h.maelle) =>
    as(e2e, user).put(habitsUrl(h, `check-ins/${day}`), {});

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await createMonth(e2e, h, NOV);
  });

  it('grows with either member, uses the pass once, and is the same for everyone', async () => {
    await recordTxn(e2e, h, h.fabien, txnBody()); // dated the 10th, recorded on Monday
    await travel(e2e, '2026-11-17T10:00:00Z', h.fabien, h.maelle, h.victor);
    expect((await confirm('2026-11-17')).status).toBe(200);
    await travel(e2e, '2026-11-19T10:00:00Z', h.fabien, h.maelle, h.victor);
    await recordTxn(e2e, h, h.maelle, txnBody());
    const mine = await habits(e2e, h, h.maelle);
    expect(mine.streak).toEqual({
      current: 3,
      best: 3,
      checkedInToday: true,
      passUsedOn: '2026-11-18',
    });
    expect(await habits(e2e, h, h.fabien)).toEqual(mine);
    expect((await habits(e2e, h, h.victor)).streak).toEqual(mine.streak);
    // Nothing says who did it.
    for (const id of [h.f, h.m, 'Fabien', 'Maëlle'])
      expect(JSON.stringify(mine)).not.toContain(id);
  });

  it('counts an offline entry on the day it was made', async () => {
    await travel(e2e, '2026-11-18T10:00:00Z', h.fabien);
    const { res } = await putTxn(
      e2e,
      h,
      h.fabien,
      txnBody(),
      idMadeAt('2026-11-17T20:00:00Z'),
    );
    expect(res.status).toBe(201);
    const { streak } = await habits(e2e, h, h.fabien);
    expect(streak).toMatchObject({ current: 1, checkedInToday: false });
  });

  it('gains nothing from creating and deleting, and offers to correct the day', async () => {
    const empty = await habits(e2e, h, h.fabien);
    const { id, version } = await recordTxn(e2e, h, h.fabien, txnBody());
    expect((await habits(e2e, h, h.fabien)).streak.current).toBe(1);
    const gone = await as(e2e, h.fabien).delete(
      `${txnUrl(h, id)}?expectedVersion=${version}`,
    );
    expect(gone.status).toBeLessThan(300);
    expect(await habits(e2e, h, h.fabien)).toEqual(empty);

    await travel(e2e, '2026-11-17T10:00:00Z', h.maelle);
    expect((await habits(e2e, h, h.maelle)).correctableDay).toBe('2026-11-16');
    const fixed = (await confirm('2026-11-16')).body;
    expect(fixed.correctableDay).toBeNull();
    expect(fixed.streak).toMatchObject({ current: 1, checkedInToday: false });
  });

  it('does not count automatic transactions', async () => {
    await recordTxn(e2e, h, h.fabien, txnBody());
    await e2e.db.execute(sql`UPDATE txn SET origin = 'recurring'`);
    expect((await habits(e2e, h, h.fabien)).streak.current).toBe(0);
  });

  it('confirms once, not for the future, and never for a Viewer', async () => {
    await confirm('2026-11-16');
    expect((await confirm('2026-11-16', h.fabien)).body.streak.current).toBe(1);
    const { rows } = await e2e.db.execute(sql`SELECT * FROM nothing_spent_day`);
    expect(rows).toHaveLength(1);
    expect((await confirm('2026-11-17')).status).toBe(400);
    expect((await confirm('2026-11-16', h.victor)).status).toBe(403);
    expect((await confirm('2026-11-16', h.olivia)).status).toBe(404);
  });

  it('starts with the feature for an existing budget (FR-039)', async () => {
    await recordTxn(e2e, h, h.fabien, txnBody());
    await e2e.db.execute(
      sql`UPDATE budget SET habits_since = '2026-11-17T09:00:00Z'`,
    );
    await travel(e2e, '2026-11-17T10:00:00Z', h.maelle);
    expect((await habits(e2e, h, h.maelle)).streak.best).toBe(0);
    expect((await confirm('2026-11-17')).body.streak.best).toBe(1);
  });
});
