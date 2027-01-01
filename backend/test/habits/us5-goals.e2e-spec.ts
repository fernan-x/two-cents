import { goalFigures } from '@two-cents/shared/domain';
import { sql } from 'drizzle-orm';
import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { habits, habitsUrl } from '../support/habits';
import {
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  shared,
  type Household,
} from '../support/planning';
import { NOV, recordTxn, txnBody, txnUrl } from '../support/tracking';
import { as, type TestUser } from '../support/users';

const DEC = '2026-12-01';
interface Line {
  id: string;
  label: string;
  seriesId: string;
  version: number;
}

/** US5: shared goals whose jars follow the linked savings lines (FR-029 to FR-032). */
describe('savings goals', () => {
  let e2e: E2eApp;
  let h: Household;
  let line: Record<string, Line>;
  const url = (rest = '') => habitsUrl(h, `goals${rest}`);
  const list = async (user: TestUser = h.maelle) =>
    (await as(e2e, user).get(url())).body;
  const create = async (over: object = {}, user: TestUser = h.maelle) => {
    const body = { name: 'Vacances', targetMinor: '100000', ...over };
    const res = await as(e2e, user).post(url(), body);
    if (res.status !== 201)
      throw new Error(`goal: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body.goals.at(-1);
  };
  const save = (label: string, amountMinor: string, over: object = {}) =>
    recordTxn(
      e2e,
      h,
      h.maelle,
      txnBody({
        amountMinor,
        parts: [{ lineId: line[label].id, amountMinor }],
        ...over,
      }),
    );
  const linesOf = async (start: string, user: TestUser) =>
    Object.fromEntries(
      (await as(e2e, user).get(monthUrl(h, start))).body.lines.map(
        (l: Line) => [l.label, l],
      ),
    ) as Record<string, Line>;
  const news = async (user: TestUser) =>
    (await habits(e2e, h, user)).celebrations.filter(
      (c: { type: string }) => c.type === 'goal',
    );

  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  afterAll(() => e2e.close());
  beforeEach(async () => {
    await e2e.reset();
    h = await seedHousehold(e2e);
    await createMonth(e2e, h, NOV);
    const both = { [h.m]: '10000', [h.f]: '10000' };
    await addLine(
      e2e,
      h,
      h.fabien,
      NOV,
      shared('recurring_shared', 'Livret', both, 'savings'),
    );
    await addLine(
      e2e,
      h,
      h.fabien,
      NOV,
      shared('recurring_shared', 'Loyer', both),
    );
    await addLine(
      e2e,
      h,
      h.fabien,
      NOV,
      personal(h.f, 'PEL Fabien', '5000', 'savings'),
    );
    await addLine(e2e, h, h.maelle, NOV, {
      ...personal(h.m, 'Surprise', '5000', 'savings'),
      isPrivate: true,
    });
    line = {
      ...(await linesOf(NOV, h.fabien)),
      ...(await linesOf(NOV, h.maelle)),
    };
  });

  it('fills with what is recorded, to the cent, and goes down without fuss', async () => {
    const goal = await create({
      startingMinor: '1000',
      lineSeriesIds: [line.Livret.seriesId],
    });
    expect(goal).toMatchObject({ savedMinor: '1000', permille: 10 });
    const { id, version } = await save('Livret', '24001');
    expect((await list(h.victor)).goals[0]).toMatchObject({
      savedMinor: '25001',
      permille: 250,
    });
    expect(await news(h.maelle)).toEqual([
      {
        key: `goal:${goal.id}:25`,
        type: 'goal',
        goalName: 'Vacances',
        percent: 25,
      },
    ]);
    // From 25 to 52 %: one celebration, for 50 %.
    await save('Livret', '27000');
    expect((await news(h.fabien)).map((c: any) => c.percent)).toEqual([50]);
    const body = { keys: [`goal:${goal.id}:50`] };
    await as(e2e, h.fabien).post(habitsUrl(h, 'celebrations/seen'), body);
    await as(e2e, h.fabien).delete(
      `${txnUrl(h, id)}?expectedVersion=${version}`,
    );
    expect((await list()).goals[0].savedMinor).toBe('28000');
    expect(await news(h.fabien)).toEqual([]);
    await save('Livret', '24001');
    expect(await news(h.fabien)).toEqual([]);
    expect((await news(h.maelle)).map((c: any) => c.percent)).toEqual([50]);
  });

  it('links a line to one goal at most, and only a line one can edit', async () => {
    const add = (label: string, user: TestUser) =>
      as(e2e, user).post(url(), {
        name: 'Autre',
        targetMinor: '100000',
        lineSeriesIds: [line[label].seriesId],
      });
    expect((await add('Livret', h.maelle)).status).toBe(201);
    expect((await add('Livret', h.fabien)).status).toBe(400);
    expect((await add('PEL Fabien', h.maelle)).body.error).toBe(
      'NOT_LINE_OWNER',
    );
    expect((await add('PEL Fabien', h.fabien)).status).toBe(201);
    // Not a savings line; and a private one, even for its owner.
    expect((await add('Loyer', h.fabien)).status).toBe(404);
    expect((await add('Surprise', h.maelle)).status).toBe(404);
    // A refused request leaves nothing behind.
    const view = await list();
    expect(view.goals).toHaveLength(2);
    expect(view.lines.map((l: any) => [l.label, l.editable])).toEqual([
      ['Livret', true],
      ['PEL Fabien', false],
    ]);
    expect(JSON.stringify(view)).not.toContain('Surprise');
  });

  it('follows the line into the next month, and stops at a line made private', async () => {
    const goal = await create(
      { lineSeriesIds: [line['PEL Fabien'].seriesId] },
      h.fabien,
    );
    await recordTxn(
      e2e,
      h,
      h.fabien,
      txnBody({
        amountMinor: '4000',
        parts: [{ lineId: line['PEL Fabien'].id, amountMinor: '4000' }],
      }),
    );
    await createMonth(e2e, h, DEC, { kind: 'previous' });
    const dec = (await linesOf(DEC, h.fabien))['PEL Fabien'];
    expect(dec.seriesId).toBe(line['PEL Fabien'].seriesId);
    await recordTxn(
      e2e,
      h,
      h.fabien,
      txnBody({
        date: '2026-12-02',
        amountMinor: '3000',
        parts: [{ lineId: dec.id, amountMinor: '3000' }],
      }),
    );
    expect((await list()).goals[0].savedMinor).toBe('7000');
    const hidden = await as(e2e, h.fabien).patch(
      monthUrl(h, DEC, `/lines/${dec.id}`),
      { expectedVersion: dec.version, isPrivate: true },
    );
    expect(hidden.status).toBe(200);
    const view = await list();
    expect(view.goals[0]).toMatchObject({
      savedMinor: '4000',
      lineSeriesIds: [],
    });
    expect(view.lines.map((l: any) => l.label)).toEqual(['Livret']);
    // Saving the goal's form does not trip over the hidden line.
    const res = await as(e2e, h.maelle).patch(url(`/${goal.id}`), {
      expectedVersion: 1,
      name: 'Ski',
      lineSeriesIds: [],
    });
    expect(res.status).toBe(200);
  });

  it('keeps who changed what, and leaves lines and transactions alone when deleted', async () => {
    const goal = await create({ lineSeriesIds: [line.Livret.seriesId] });
    await save('Livret', '5000');
    const patch = (body: object) =>
      as(e2e, h.fabien).patch(url(`/${goal.id}`), body);
    expect(
      (await patch({ expectedVersion: 1, targetMinor: '20000' })).body.goals[0],
    ).toMatchObject({ permille: 250, version: 2 });
    expect((await patch({ expectedVersion: 1, name: 'X' })).status).toBe(409);
    expect((await patch({ expectedVersion: 2, archived: true })).status).toBe(
      200,
    );
    expect(await news(h.maelle)).toEqual([]);
    const gone = await as(e2e, h.fabien).delete(
      `${url(`/${goal.id}`)}?expectedVersion=3`,
    );
    expect(gone.body.goals).toEqual([]);
    expect(gone.body.lines[0].goalId).toBeNull();
    const { changes } = (await as(e2e, h.victor).get(url('/history'))).body;
    expect(changes.map((c: any) => c.action)).toEqual([
      'deleted',
      'updated',
      'updated',
      'created',
    ]);
    expect(changes[2]).toMatchObject({
      actorMembershipId: h.f,
      goalName: 'Vacances',
      changes: [{ field: 'targetMinor', old: '100000', new: '20000' }],
    });
    const kept = await e2e.db.execute<{ n: number }>(
      sql`SELECT count(*)::int AS n FROM txn_part WHERE line_id = ${line.Livret.id}`,
    );
    expect(kept.rows[0].n).toBe(1);
  });

  it('refuses amounts and names out of bounds', async () => {
    for (const over of [
      { targetMinor: '0' },
      { targetMinor: '100000001' },
      { startingMinor: '-1' },
      { name: 'x'.repeat(61) },
    ]) {
      const body = { name: 'Vacances', targetMinor: '100000', ...over };
      expect((await as(e2e, h.maelle).post(url(), body)).status).toBe(400);
    }
  });

  it('agrees with an independent sum of many contributions', async () => {
    await create({
      targetMinor: '777777',
      startingMinor: '333',
      lineSeriesIds: [line.Livret.seriesId],
    });
    let sum = 0n;
    for (let i = 1; i <= 25; i++) {
      const amount = BigInt((i * 7919) % 9973) + 1n;
      sum += amount;
      await save('Livret', amount.toString());
    }
    const expected = goalFigures({
      target: 777777n,
      starting: 333n,
      contributed: sum,
    });
    expect((await list()).goals[0]).toMatchObject({
      savedMinor: expected.saved.toString(),
      permille: expected.permille,
    });
  });
});
