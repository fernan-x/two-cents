import { strFromU8, unzipSync } from 'fflate';
import { sql } from 'drizzle-orm';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habitsUrl } from '../support/habits';
import {
  createMonth,
  seedHousehold,
  type Household,
} from '../support/planning';
import { NOV } from '../support/tracking';
import { as } from '../support/users';

/** T023: the household's habits and one's own preferences are in the GDPR export (Principle III). */
describe('habits in the export', () => {
  let e2e: E2eApp;
  let h: Household;
  beforeAll(async () => {
    e2e = await createE2eApp();
    await e2e.reset();
    h = await seedHousehold(e2e);
  });
  afterAll(() => e2e.close());

  const binary = (res: any, cb: (err: Error | null, body: Buffer) => void) => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  };
  const files = async (token: string) => {
    const res = await e2e
      .client()
      .get('/v1/me/export')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse(binary);
    expect(res.status).toBe(200);
    const zip = unzipSync(new Uint8Array(res.body as Buffer));
    return (name: string) => (zip[name] ? strFromU8(zip[name]) : '');
  };

  it('exports them, other people’s settings excepted', async () => {
    await createMonth(e2e, h, NOV);
    await as(e2e, h.maelle).put(habitsUrl(h, 'check-ins/2026-11-16'), {});
    await as(e2e, h.maelle).put(habitsUrl(h, 'habit-preferences'), {
      streak: true,
      badges: true,
      nudges: true,
      nudgeHour: 11,
    });
    await e2e.db.execute(
      sql`INSERT INTO month_review SELECT id, now() FROM budget_month`,
    );
    await e2e.db
      .execute(sql`INSERT INTO nudge_log (user_id, sent_on, budget_id, kind)
      VALUES (${h.maelle.userId}, '2026-11-15', ${h.budgetId}, 'check_in')`);
    await as(e2e, h.maelle).put(habitsUrl(h, 'mascot'), {
      name: 'Neige',
      collar: 'red',
    });
    await as(e2e, h.maelle).post(habitsUrl(h, 'goals'), {
      name: 'Vacances',
      targetMinor: '200000',
    });
    const hers = await files(h.maelle.token);
    const his = await files(h.fabien.token);
    for (const csv of [hers, his]) {
      expect(csv('nothing_spent_days.csv')).toContain('2026-11-16');
      expect(csv('month_reviews.csv')).toContain(NOV);
      expect(csv('mascot.csv')).toContain('Neige');
      expect(csv('savings_goals.csv')).toContain('200000');
      expect(csv('savings_goal_history.csv')).toContain('Vacances');
    }
    expect(hers('habit_preferences.csv')).toContain('11');
    expect(hers('nudges.csv')).toContain('check_in');
    expect(his('habit_preferences.csv')).not.toContain('11');
    expect(his('nudges.csv')).not.toContain('check_in');
  });
});
