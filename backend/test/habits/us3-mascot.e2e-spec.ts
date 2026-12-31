import { sql } from 'drizzle-orm';
import { changeStatus, travel } from '../support/dashboard';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habits, habitsUrl } from '../support/habits';
import { addIncome, seedHousehold, type Household } from '../support/planning';
import { NOV, seedNovemberLines } from '../support/tracking';
import { as, type TestUser } from '../support/users';

/** US3: the household's dog, and each celebration shown once per member (FR-018 to FR-021). */
describe('mascot and celebrations', () => {
  let e2e: E2eApp;
  let h: Household;
  const put = (user: TestUser, body: object) =>
    as(e2e, user).put(habitsUrl(h, 'mascot'), body);
  const seen = (user: TestUser, keys: string[]) =>
    as(e2e, user).post(habitsUrl(h, 'celebrations/seen'), { keys });
  const checkIn = (day: string) =>
    e2e.db.execute(
      sql`INSERT INTO nothing_spent_day (budget_id, day, confirmed_at) VALUES (${h.budgetId}, ${day}, now())`,
    );

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
  });

  it('is one dog for the household, unnamed at first', async () => {
    expect((await habits(e2e, h, h.victor)).mascot).toEqual({
      name: null,
      collar: 'red',
    });
    const neige = { name: 'Neige', collar: 'blue' };
    expect((await put(h.maelle, neige)).status).toBe(200);
    for (const user of [h.fabien, h.maelle, h.victor])
      expect((await habits(e2e, h, user)).mascot).toEqual(neige);
    expect((await put(h.victor, neige)).status).toBe(403);
    for (const bad of [
      { name: '', collar: 'red' },
      { name: 'x'.repeat(21), collar: 'red' },
      { name: 'Neige', collar: 'pink' },
    ])
      expect((await put(h.fabien, bad)).status).toBe(400);
  });

  it('keeps the mascot on for an app that does not know the setting', async () => {
    const old = { streak: true, badges: true, nudges: false, nudgeHour: 19 };
    const url = habitsUrl(h, 'habit-preferences');
    const res = await as(e2e, h.maelle).put(url, old);
    expect(res.body.mascot).toBe(true);
    await as(e2e, h.maelle).put(url, { ...old, mascot: false });
    expect((await habits(e2e, h, h.maelle)).preferences.mascot).toBe(false);
    expect((await habits(e2e, h, h.fabien)).preferences.mascot).toBe(true);
  });

  it('celebrates a new record once per member, and withdraws it when it no longer holds', async () => {
    for (let d = 10; d <= 16; d++) await checkIn(`2026-11-${d}`);
    const key = 'streak:2026-11-10';
    const expected = [{ key, type: 'streak', days: 7 }];
    expect((await habits(e2e, h, h.maelle)).celebrations).toEqual(expected);
    expect((await seen(h.maelle, [key])).status).toBe(204);
    expect((await seen(h.maelle, [key])).status).toBe(204);
    expect((await habits(e2e, h, h.maelle)).celebrations).toEqual([]);
    expect((await habits(e2e, h, h.fabien)).celebrations).toEqual(expected);

    // The same streak growing is not news again.
    await travel(e2e, '2026-11-17T10:00:00Z', h.fabien, h.maelle);
    await checkIn('2026-11-17');
    expect((await habits(e2e, h, h.maelle)).celebrations).toEqual([]);
    await e2e.db.execute(sql`DELETE FROM nothing_spent_day`);
    expect((await habits(e2e, h, h.fabien)).celebrations).toEqual([]);
    expect((await seen(h.fabien, ['anything'])).status).toBe(400);
  });

  it('celebrates a month closed with something left, not one that went over', async () => {
    await seedNovemberLines(e2e, h);
    await changeStatus(e2e, h, NOV, 'activate', 'close');
    // Nothing is counted as income yet, so the month ends below zero.
    expect((await habits(e2e, h, h.maelle)).celebrations).toEqual([]);
    await changeStatus(e2e, h, NOV, 'reopen');
    await addIncome(e2e, h, h.fabien, NOV, '900000');
    await changeStatus(e2e, h, NOV, 'close');
    const [c] = (await habits(e2e, h, h.maelle)).celebrations;
    expect(c).toMatchObject({ type: 'month', monthStart: NOV });
    // Someone who opens the app weeks later is not greeted with old news.
    await travel(e2e, '2026-11-30T10:00:00Z', h.fabien);
    expect((await habits(e2e, h, h.fabien)).celebrations).toEqual([]);
  });
});
