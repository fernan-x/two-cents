import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { removeMaelle } from '../support/former-member';
import {
  addLine,
  createMonth,
  monthUrl,
  personal,
  seedHousehold,
  shared,
  type Household,
} from '../support/planning';
import { as, type TestUser } from '../support/users';

const OCT = '2026-10-01';
const NOV = '2026-11-01';
const DEC = '2026-12-01';

/** Spec 008 US2: every editor plans everyone's personal lines, except private ones. */
describe("everyone's personal lines", () => {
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

  const month = async (user: TestUser, start = NOV) =>
    (await as(e2e, user).get(monthUrl(h, start))).body;
  const find = (detail: any, label: string) =>
    detail.lines.find((l: any) => l.label === label);
  const lineUrl = (id: string, start = NOV) =>
    monthUrl(h, start, `/lines/${id}`);
  const secret = (label: string, totalMinor = '6000') => ({
    ...personal(h.m, label, totalMinor),
    isPrivate: true,
  });
  const order = (user: TestUser, owner: string, lineIds: string[]) =>
    as(e2e, user).put(monthUrl(h, NOV, '/lines/order'), {
      group: 'personal',
      ownerMembershipId: owner,
      lineIds,
    });

  it('adds, changes and deletes in both directions; only that person is affected', async () => {
    for (const [editor, owner, other] of [
      [h.fabien, h.m, h.f],
      [h.maelle, h.f, h.m],
    ] as const) {
      const added = await addLine(
        e2e,
        h,
        editor,
        NOV,
        personal(owner, 'Sport', '2990'),
      );
      const line = find(added, 'Sport');
      expect(line).toMatchObject({
        ownerMembershipId: owner,
        editable: true,
        shares: [{ membershipId: owner, amountMinor: '2990' }],
      });
      const left = (d: any, id: string) =>
        d.summary.members.find((m: any) => m.membershipId === id);
      const before = left(added, other);
      const changed = await as(e2e, editor).patch(lineUrl(line.id), {
        expectedVersion: 1,
        label: 'Gym',
        scope: 'this_month_only',
        amount: { entry: 'total', totalMinor: '3500' },
      });
      expect(changed.status).toBe(200);
      expect(find(changed.body, 'Gym')).toMatchObject({
        totalMinor: '3500',
        isException: true,
        ownerMembershipId: owner,
      });
      expect(left(changed.body, other)).toEqual(before);
      const removed = await as(e2e, editor).delete(
        `${lineUrl(line.id)}?expectedVersion=2`,
      );
      expect(removed.status).toBe(200);
      expect(removed.body.lines).toEqual([]);
    }
  });

  it('lets only the person concerned make a line private', async () => {
    const created = await as(e2e, h.fabien).post(
      monthUrl(h, NOV, '/lines'),
      secret('Sport'),
    );
    expect(created.body.error).toBe('NOT_LINE_OWNER');
    const line = find(
      await addLine(e2e, h, h.fabien, NOV, personal(h.m, 'Sport', '2990')),
      'Sport',
    );
    const hide = (user: TestUser) =>
      as(e2e, user).patch(lineUrl(line.id), {
        expectedVersion: 1,
        isPrivate: true,
      });
    expect((await hide(h.fabien)).body.error).toBe('NOT_LINE_OWNER');
    // Sent unchanged, as the form of the phone app does.
    const same = await as(e2e, h.fabien).patch(lineUrl(line.id), {
      expectedVersion: 1,
      isPrivate: false,
      label: 'Sport',
    });
    expect(same.status).toBe(200);
    const mine = await as(e2e, h.maelle).patch(lineUrl(line.id), {
      expectedVersion: 2,
      isPrivate: true,
    });
    expect(find(mine.body, 'Sport').isPrivate).toBe(true);
  });

  it('keeps private lines hidden and out of reach', async () => {
    const line = find(
      await addLine(e2e, h, h.maelle, NOV, secret('Psy')),
      'Psy',
    );
    for (const expectedVersion of [1, 7]) {
      for (const body of [
        { label: 'x' },
        { isPrivate: false },
        { group: 'recurring_shared' },
      ]) {
        const res = await as(e2e, h.fabien).patch(lineUrl(line.id), {
          expectedVersion,
          ...body,
        });
        expect(res.status).toBe(404);
        expect(JSON.stringify(res.body)).not.toContain('Psy');
      }
      const res = await as(e2e, h.fabien).delete(
        `${lineUrl(line.id)}?expectedVersion=${expectedVersion}`,
      );
      expect(res.status).toBe(404);
    }
    expect(find(await month(h.maelle), 'Psy')).toMatchObject({ version: 1 });
  });

  it('never moves a personal line to someone else; a shared line may become anyone’s', async () => {
    const sport = find(
      await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'Sport', '2990')),
      'Sport',
    );
    for (const user of [h.fabien, h.maelle]) {
      const res = await as(e2e, user).patch(lineUrl(sport.id), {
        expectedVersion: 1,
        ownerMembershipId: h.f,
      });
      expect(res.body.error).toBe('NOT_LINE_OWNER');
    }
    const rent = find(
      await addLine(
        e2e,
        h,
        h.fabien,
        NOV,
        shared('recurring_shared', 'Loyer', { [h.f]: '100' }),
      ),
      'Loyer',
    );
    const moved = await as(e2e, h.fabien).patch(lineUrl(rent.id), {
      expectedVersion: 1,
      group: 'personal',
      ownerMembershipId: h.m,
      amount: { entry: 'total', totalMinor: '100' },
    });
    expect(moved.status).toBe(200);
    expect(find(moved.body, 'Loyer')).toMatchObject({
      ownerMembershipId: h.m,
      shares: [{ membershipId: h.m, amountMinor: '100' }],
    });
  });

  it('reorders visible lines around hidden ones, without naming them', async () => {
    await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'A', '100'));
    await addLine(e2e, h, h.maelle, NOV, secret('Psy'));
    await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'B', '100'));
    const all = await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'C', '100'));
    const id = (label: string) => find(all, label).id as string;

    const done = await order(h.fabien, h.m, [id('C'), id('A'), id('B')]);
    expect(done.status).toBe(200);
    const mine = (await month(h.maelle)).lines;
    expect(mine.map((l: any) => l.label)).toEqual(['C', 'Psy', 'A', 'B']);
    expect(find({ lines: mine }, 'Psy').version).toBe(1);

    const stale = await order(h.fabien, h.m, [id('C'), id('A')]);
    expect(stale.status).toBe(409);
    expect(stale.body.current).toEqual([id('C'), id('A'), id('B')]);
    // Naming a hidden line is no way to learn about it.
    const guess = await order(h.fabien, h.m, [
      id('C'),
      id('Psy'),
      id('A'),
      id('B'),
    ]);
    expect(guess.body.current).toEqual([id('C'), id('A'), id('B')]);
    // Its owner sees and orders everything.
    const own = await order(h.maelle, h.m, [
      id('Psy'),
      id('A'),
      id('B'),
      id('C'),
    ]);
    expect(own.body.lines.map((l: any) => l.label)).toEqual([
      'Psy',
      'A',
      'B',
      'C',
    ]);
  });

  it('"from this month on" reaches later months, except where the line became private', async () => {
    await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'Sport', '2990'));
    await addLine(e2e, h, h.maelle, NOV, personal(h.m, 'Forfait', '1500'));
    const dec = await createMonth(e2e, h, DEC, { kind: 'previous' });
    const hidden = await as(e2e, h.maelle).patch(
      lineUrl(find(dec, 'Sport').id, DEC),
      { expectedVersion: find(dec, 'Sport').version, isPrivate: true },
    );
    expect(hidden.status).toBe(200);
    for (const label of ['Sport', 'Forfait']) {
      const line = find(await month(h.fabien), label);
      const res = await as(e2e, h.fabien).patch(lineUrl(line.id), {
        expectedVersion: line.version,
        scope: 'from_this_month_on',
        amount: { entry: 'total', totalMinor: '4000' },
      });
      expect(res.status).toBe(200);
    }
    const later = await month(h.maelle, DEC);
    expect(find(later, 'Sport').totalMinor).toBe('2990');
    expect(find(later, 'Forfait').totalMinor).toBe('4000');
  });

  it('refuses viewers, outsiders, people who do not count, and closed months', async () => {
    const line = find(
      await addLine(e2e, h, h.fabien, NOV, personal(h.m, 'Sport', '2990')),
      'Sport',
    );
    const attempts = (user: TestUser) => [
      as(e2e, user).post(monthUrl(h, NOV, '/lines'), personal(h.m, 'x', '100')),
      as(e2e, user).patch(lineUrl(line.id), { expectedVersion: 1, label: 'x' }),
      as(e2e, user).delete(`${lineUrl(line.id)}?expectedVersion=1`),
      order(user, h.m, [line.id]),
    ];
    for (const res of await Promise.all(attempts(h.victor)))
      expect(res.status).toBe(403);
    for (const res of await Promise.all(attempts(h.olivia)))
      expect(res.status).toBe(404);
    const viewer = await as(e2e, h.fabien).post(
      monthUrl(h, NOV, '/lines'),
      personal(h.v, 'x', '100'),
    );
    expect(viewer.body.error).toBe('INVALID_MONTH');
    expect((await month(h.victor)).lines).toMatchObject([
      { label: 'Sport', version: 1, editable: false },
    ]);
    for (const action of ['activate', 'close'])
      await as(e2e, h.fabien).post(monthUrl(h, NOV, '/status'), { action });
    for (const res of await Promise.all(attempts(h.fabien)))
      expect(res.body.error).toBe('MONTH_CLOSED');
  });

  it('leaves the lines of someone who left as they are', async () => {
    await createMonth(e2e, h, OCT);
    const line = find(
      await addLine(e2e, h, h.maelle, OCT, personal(h.m, 'Sport', '2990')),
      'Sport',
    );
    await removeMaelle(e2e, h);
    expect(find(await month(h.fabien, OCT), 'Sport').editable).toBe(false);
    for (const res of [
      await as(e2e, h.fabien).patch(lineUrl(line.id, OCT), {
        expectedVersion: 1,
        label: 'x',
      }),
      await as(e2e, h.fabien).delete(
        `${lineUrl(line.id, OCT)}?expectedVersion=1`,
      ),
      await as(e2e, h.fabien).post(
        monthUrl(h, OCT, '/lines'),
        personal(h.m, 'x', '100'),
      ),
    ])
      expect(res.body.error).toBe('NOT_LINE_OWNER');
  });
});
