import { randomUUID } from 'node:crypto';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { removeMaelle } from '../support/former-member';
import {
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  type Household,
} from '../support/planning';
import {
  NOV,
  type NovemberLines,
  putTxn,
  recordTxn,
  seedNovemberLines,
  txnBody,
  txnUrl,
} from '../support/tracking';
import { as, type TestUser } from '../support/users';

const OCT = '2026-10-01';

/** Spec 008 US3: every editor records spending on everyone's lines, except private ones. */
describe("everyone's spending", () => {
  let e2e: E2eApp;
  let h: Household;
  let L: NovemberLines;
  let sport: string;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    L = await seedNovemberLines(e2e, h);
    const detail = await addLine(
      e2e,
      h,
      h.maelle,
      NOV,
      personal(h.m, 'Sport', '2990'),
    );
    sport = detail.lines.find((l: any) => l.label === 'Sport').id;
  });

  const onSport = (over: object = {}) =>
    txnBody({
      label: 'Salle',
      amountMinor: '2990',
      payer: { kind: 'member', membershipId: h.m },
      parts: [{ lineId: sport, amountMinor: '2990' }],
      ...over,
    });
  const actual = async () =>
    (
      await as(e2e, h.maelle).get(monthUrl(h, NOV, '/tracking'))
    ).body.lines.find((l: any) => l.lineId === sport).actual;
  const rules = `/recurring-transactions`;
  const seriesOf = async (user: TestUser, id: string) =>
    (await as(e2e, user).get(monthUrl(h, NOV))).body.lines.find(
      (l: any) => l.id === id,
    ).seriesId;

  it('records, changes and deletes; the actual amount and the history follow', async () => {
    const txn = await recordTxn(e2e, h, h.fabien, onSport());
    expect(await actual()).toBe('2990');
    const list = await as(e2e, h.fabien).get(monthUrl(h, NOV, '/transactions'));
    expect(list.body.transactions[0].can).toEqual({ edit: true, delete: true });
    const changed = await as(e2e, h.fabien).patch(txnUrl(h, txn.id), {
      expectedVersion: 1,
      amountMinor: '3500',
    });
    expect(changed.status).toBe(200);
    expect(await actual()).toBe('3500');
    const removed = await as(e2e, h.fabien).delete(
      `${txnUrl(h, txn.id)}?expectedVersion=2`,
    );
    expect(removed.status).toBe(204);
    expect(await actual()).toBeNull();
    const history = await as(e2e, h.maelle).get(
      monthUrl(h, NOV, '/history?all=true'),
    );
    const entries = history.body.changes.filter(
      (c: any) => c.entity === 'transaction',
    );
    expect(entries.map((c: any) => c.action)).toEqual([
      'deleted',
      'updated',
      'created',
    ]);
    for (const c of entries)
      expect(c).toMatchObject({
        actor: { displayName: 'Fabien' },
        owner: { displayName: 'Maëlle' },
      });
  });

  it('works for "paid as planned", recurring expenses and bank files', async () => {
    const paid = await as(e2e, h.fabien).post(
      monthUrl(h, NOV, `/lines/${sport}/paid-as-planned`),
      { txnId: randomUUID() },
    );
    expect(paid.status).toBe(201);
    expect(paid.body.payer).toEqual({ kind: 'member', membershipId: h.m });

    const rule = await as(e2e, h.fabien).post(
      `/v1/budgets/${h.budgetId}${rules}`,
      {
        label: 'Salle',
        amountMinor: '2990',
        dayOfMonth: 20,
        payer: { kind: 'member', membershipId: h.m },
        paymentMethod: 'personal_card',
        seriesId: await seriesOf(h.fabien, sport),
        startsOn: NOV,
      },
    );
    expect(rule.status).toBe(201);

    const file = await as(e2e, h.fabien).post(
      `/v1/budgets/${h.budgetId}/transaction-imports`,
      {
        dryRun: false,
        account: { kind: 'member', membershipId: h.m },
        rows: [
          {
            rowId: randomUUID(),
            date: '2026-11-12',
            amountMinor: '1000',
            label: 'Salle',
            isPlanned: false,
            isShared: false,
            include: true,
            importKey: 'a',
            parts: [{ lineId: sport, amountMinor: '1000' }],
          },
        ],
      },
    );
    expect(file.body.created).toBe(1);
    expect(await actual()).toBe('3990');
  });

  it('keeps private lines out of reach, alone or in a split', async () => {
    const alone = await putTxn(
      e2e,
      h,
      h.fabien,
      onSport({ parts: [{ lineId: L.psy, amountMinor: '2990' }] }),
    );
    expect(alone.res.body.error).toBe('NOT_LINE_OWNER');
    const paid = await as(e2e, h.fabien).post(
      monthUrl(h, NOV, `/lines/${L.psy}/paid-as-planned`),
      { txnId: randomUUID() },
    );
    expect(paid.body.error).toBe('NOT_LINE_OWNER');

    const split = await recordTxn(
      e2e,
      h,
      h.maelle,
      onSport({
        label: 'Secret',
        parts: [
          { lineId: sport, amountMinor: '2000' },
          { lineId: L.psy, amountMinor: '990' },
        ],
      }),
    );
    const res = await as(e2e, h.fabien).patch(txnUrl(h, split.id), {
      expectedVersion: 1,
      label: 'x',
    });
    expect(res.body.error).toBe('NOT_LINE_OWNER');
    for (const version of [1, 9]) {
      const gone = await as(e2e, h.fabien).delete(
        `${txnUrl(h, split.id)}?expectedVersion=${version}`,
      );
      expect(gone.status).toBeGreaterThanOrEqual(400);
      expect(JSON.stringify(gone.body)).not.toContain('Secret');
    }
  });

  it('keeps a private expense private in the history when it changes month or line', async () => {
    await createMonth(e2e, h, OCT, { kind: 'month', monthStart: NOV });
    const body = onSport({
      label: 'Secret',
      parts: [{ lineId: L.psy, amountMinor: '2990' }],
    });
    const moved = await recordTxn(e2e, h, h.maelle, body);
    const toOctober = await as(e2e, h.maelle).patch(txnUrl(h, moved.id), {
      expectedVersion: 1,
      date: '2026-10-10',
    });
    expect(toOctober.status).toBe(200);
    for (const start of [OCT, NOV]) {
      const history = await as(e2e, h.fabien).get(
        monthUrl(h, start, '/history?all=true'),
      );
      expect(JSON.stringify(history.body)).not.toContain('Secret');
    }
  });

  it('does not push an expense into a line that is private in the other month', async () => {
    const oct = await createMonth(
      e2e,
      h,
      OCT,
      { kind: 'month', monthStart: NOV },
      h.maelle,
    );
    const there = oct.lines.find((l: any) => l.label === 'Sport');
    await as(e2e, h.maelle).patch(monthUrl(h, OCT, `/lines/${there.id}`), {
      expectedVersion: there.version,
      isPrivate: true,
    });
    const txn = await recordTxn(e2e, h, h.fabien, onSport());
    const moved = await as(e2e, h.fabien).patch(txnUrl(h, txn.id), {
      expectedVersion: 1,
      date: '2026-10-10',
    });
    expect(moved.status).toBe(200);
    expect(moved.body).toMatchObject({
      label: 'Salle',
      parts: [{ lineId: null, needsReview: true }],
    });
  });

  it('refuses viewers, outsiders and closed months', async () => {
    const txn = await recordTxn(e2e, h, h.fabien, onSport());
    const attempts = (user: TestUser) => [
      putTxn(e2e, h, user, onSport()).then((r) => r.res),
      as(e2e, user).patch(txnUrl(h, txn.id), {
        expectedVersion: 1,
        label: 'x',
      }),
      as(e2e, user).delete(`${txnUrl(h, txn.id)}?expectedVersion=1`),
      as(e2e, user).post(monthUrl(h, NOV, `/lines/${sport}/paid-as-planned`), {
        txnId: randomUUID(),
      }),
    ];
    for (const res of await Promise.all(attempts(h.victor)))
      expect(res.status).toBe(403);
    for (const res of await Promise.all(attempts(h.olivia)))
      expect(res.status).toBe(404);
    for (const action of ['activate', 'close'])
      await as(e2e, h.fabien).post(monthUrl(h, NOV, '/status'), { action });
    for (const res of await Promise.all(attempts(h.fabien)))
      expect(res.body.error).toBe('MONTH_CLOSED');
    expect(await actual()).toBe('2990');
  });

  it('leaves the spending of someone who left as it is', async () => {
    await createMonth(e2e, h, OCT, { kind: 'month', monthStart: NOV });
    const oct = (await as(e2e, h.fabien).get(monthUrl(h, OCT))).body;
    const there = oct.lines.find((l: any) => l.label === 'Sport').id;
    const txn = await recordTxn(
      e2e,
      h,
      h.fabien,
      onSport({
        date: '2026-10-10',
        parts: [{ lineId: there, amountMinor: '2990' }],
      }),
    );
    await removeMaelle(e2e, h);
    const list = await as(e2e, h.fabien).get(monthUrl(h, OCT, '/transactions'));
    expect(list.body.transactions[0].can).toEqual({
      edit: false,
      delete: false,
    });
    const res = await as(e2e, h.fabien).patch(txnUrl(h, txn.id), {
      expectedVersion: 1,
      label: 'x',
    });
    expect(res.body.error).toBe('NOT_LINE_OWNER');
  });
});
