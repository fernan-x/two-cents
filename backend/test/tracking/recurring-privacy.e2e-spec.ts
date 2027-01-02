import { strFromU8, unzipSync } from 'fflate';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { monthUrl, seedHousehold, type Household } from '../support/planning';
import {
  NOV,
  type NovemberLines,
  seedNovemberLines,
} from '../support/tracking';
import { as, type TestUser } from '../support/users';

/** Spec 008 R5: a recurring expense on a private line stays between its owner and the server. */
describe('recurring expenses on private lines', () => {
  let e2e: E2eApp;
  let h: Household;
  let L: NovemberLines;
  let ruleId: string;
  const SECRET = 'Séance confidentielle';
  const url = (id = '') =>
    `/v1/budgets/${h.budgetId}/recurring-transactions${id && `/${id}`}`;
  const seriesOf = async (user: TestUser, lineId: string): Promise<string> => {
    const { body } = await as(e2e, user).get(monthUrl(h, NOV));
    return body.lines.find((l: { id: string }) => l.id === lineId).seriesId;
  };

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    L = await seedNovemberLines(e2e, h);
    const res = await as(e2e, h.maelle).post(url(), {
      label: SECRET,
      amountMinor: '7317',
      dayOfMonth: 20,
      payer: { kind: 'member', membershipId: h.m },
      paymentMethod: 'personal_card',
      seriesId: await seriesOf(h.maelle, L.psy),
      startsOn: NOV,
    });
    expect(res.status).toBe(201);
    ruleId = res.body.id;
  });

  it('is left out of the list for the others, and shown to its owner', async () => {
    for (const user of [h.fabien, h.victor])
      expect((await as(e2e, user).get(url())).body.rules).toEqual([]);
    expect((await as(e2e, h.maelle).get(url())).body.rules).toMatchObject([
      { id: ruleId, label: SECRET, lineLabel: 'Psy' },
    ]);
  });

  it('cannot be changed or deleted by the others, and does not show its state', async () => {
    for (const expectedVersion of [1, 9]) {
      const patch = await as(e2e, h.fabien).patch(url(ruleId), {
        expectedVersion,
        amountMinor: '1',
      });
      expect(patch.status).toBe(404);
      expect(JSON.stringify(patch.body)).not.toContain(SECRET);
    }
    const gone = await as(e2e, h.fabien).delete(
      `${url(ruleId)}?expectedVersion=1`,
    );
    expect(gone.status).toBe(404);
    const mine = await as(e2e, h.maelle).patch(url(ruleId), {
      expectedVersion: 1,
      amountMinor: '7400',
    });
    expect(mine.body).toMatchObject({ amountMinor: '7400', version: 2 });
  });

  it('is only "private" in the history of the others', async () => {
    const entry = async (user: TestUser) =>
      (
        await as(e2e, user).get(monthUrl(h, NOV, '/history?all=true'))
      ).body.changes.find(
        (c: { entity: string }) => c.entity === 'recurring_rule',
      );
    expect(await entry(h.fabien)).toMatchObject({
      private: true,
      label: null,
      changes: [],
      owner: null,
    });
    expect(await entry(h.maelle)).toMatchObject({
      private: false,
      label: SECRET,
      owner: { membershipId: h.m },
    });
  });

  it('is left out of the data export of the others', async () => {
    const rules = async (user: TestUser) => {
      const res = await as(e2e, user)
        .get('/v1/me/export')
        .buffer(true)
        .parse((r, cb) => {
          const chunks: Buffer[] = [];
          r.on('data', (c: Buffer) => chunks.push(c));
          r.on('end', () => cb(null, Buffer.concat(chunks)));
        });
      const files = unzipSync(new Uint8Array(res.body as Buffer));
      return Object.values(files)
        .map((f) => strFromU8(f))
        .join('\n');
    };
    expect(await rules(h.fabien)).not.toContain(SECRET);
    expect(await rules(h.maelle)).toContain(SECRET);
  });
});
