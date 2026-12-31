import { strFromU8, unzipSync } from 'fflate';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import {
  monthUrl,
  seedHousehold,
  seedNovembre2026,
  type Household,
} from '../support/planning';
import { NOV } from '../support/tracking';
import { as } from '../support/users';

/** T078: transfer marks and one's own recap preference are in the GDPR export (Principle III). */
describe('dashboard data in the export', () => {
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

  it('exports them', async () => {
    await seedNovembre2026(e2e, h);
    await as(e2e, h.maelle).put(monthUrl(h, NOV, '/transfers/me'), {
      amountMinor: '186252',
    });
    await as(e2e, h.maelle).put(`/v1/budgets/${h.budgetId}/recap-preference`, {
      enabled: true,
    });
    const files = async (token: string) => {
      const res = await e2e
        .client()
        .get('/v1/me/export')
        .set('Authorization', `Bearer ${token}`)
        .buffer(true)
        .parse(binary);
      expect(res.status).toBe(200);
      const zip = unzipSync(new Uint8Array(res.body as Buffer));
      const csv = (name: string) => (zip[name] ? strFromU8(zip[name]) : '');
      return {
        transfers: csv('transfers.csv'),
        recap: csv('recap_preferences.csv'),
      };
    };
    const hers = await files(h.maelle.token);
    expect(hers.transfers).toContain('186252');
    expect(hers.recap).toContain('true');
    const his = await files(h.fabien.token);
    expect(his.transfers).toContain('186252');
    expect(his.recap).not.toContain('true');
  });
});
