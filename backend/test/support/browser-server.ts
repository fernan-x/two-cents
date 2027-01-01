/**
 * The real backend for the web app's browser tests (web/e2e): its own database, mail kept in memory,
 * fake Apple and Google, and a clock running from 16 November 2026. A second port, for this computer
 * only, creates households and reads mails. Never part of a build.
 */
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { Client } from 'pg';
import { DATABASE, SERVER } from './browser-env';
import { seedMember } from './budgets';
import { changeStatus } from './dashboard';
import { createE2eApp } from './e2e-app';
import { fakeProviders } from './fake-providers';
import * as planning from './planning';
import { recordTxn } from './tracking';
import { as, signUpUser } from './users';

const PORT = Number(process.env.BROWSER_TEST_PORT ?? 4173);

async function main(): Promise<void> {
  const admin = new Client({ connectionString: `${SERVER}/two_cents_test` });
  await admin.connect();
  const found = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DATABASE],
  );
  if (!found.rowCount) await admin.query(`CREATE DATABASE ${DATABASE}`);
  await admin.end();

  execSync('pnpm exec drizzle-kit migrate', {
    cwd: `${__dirname}/../..`,
    env: process.env,
    stdio: 'pipe',
  });

  const e2e = await createE2eApp(fakeProviders().overrides);
  await e2e.reset();
  const started = Date.now();
  // Running, not frozen: tokens expire and "latest" has an order.
  e2e.clock.now = () =>
    new Date(Date.parse(planning.TODAY) + Date.now() - started);

  /** Novembre 2026 of the spec, active, with a few transactions. */
  const household = async (contributors: number) => {
    const h = await planning.seedHousehold(e2e);
    for (const firstName of ['Inès', 'Noé', 'Jade', 'Tom'].slice(
      0,
      contributors - 2,
    ))
      await seedMember(
        e2e,
        h.budgetId,
        await signUpUser(e2e, { firstName }),
        'member',
        new Date('2025-01-10T11:00:00Z'),
      );
    await planning.seedNovembre2026(e2e, h);
    await changeStatus(e2e, h, '2026-11-01', 'activate');
    const month = await as(e2e, h.fabien).get(
      planning.monthUrl(h, '2026-11-01'),
    );
    const lines = month.body.lines as { id: string; label: string }[];
    const line = (label: string) => lines.find((l) => l.label === label)!.id;
    const spend = (
      label: string,
      amountMinor: string,
      on: string | null,
      payer: object = { kind: 'joint' },
    ) =>
      recordTxn(e2e, h, h.maelle, {
        date: '2026-11-10',
        amountMinor,
        label,
        payer,
        parts: on ? [{ lineId: line(on), amountMinor }] : [],
        origin: 'quick_add',
      });
    await spend('Virement loyer', '190000', 'Loyer');
    await spend('Leclerc', '4230', 'Courses');
    await spend('Cadeau surprise', '2599', null, {
      kind: 'member',
      membershipId: h.m,
    });
    return h;
  };

  await e2e.app.listen(PORT, 'localhost');
  createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const answer = async (): Promise<unknown> => {
      if (url.pathname === '/household')
        return household(Number(url.searchParams.get('members') ?? 2));
      if (url.pathname === '/mail') {
        await e2e.drainOutbox();
        return e2e.mailbox.filter({ to: url.searchParams.get('to')! });
      }
      return { ready: true };
    };
    answer().then(
      (body) =>
        res
          .setHeader('Content-Type', 'application/json')
          .end(JSON.stringify(body)),
      (error: unknown) => {
        res.statusCode = 500;
        res.end(String(error));
      },
    );
  }).listen(PORT + 1, '127.0.0.1');
}

void main();
