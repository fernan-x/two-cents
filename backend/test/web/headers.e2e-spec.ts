import { createE2eApp, type E2eApp } from '../support/e2e-app';
import { createMonth, monthUrl, seedHousehold } from '../support/planning';
import { as } from '../support/users';

/** Spec 007 FR-033: nothing of the household may stay in a shared browser's cache. */
describe('response headers', () => {
  let e2e: E2eApp;
  beforeAll(async () => {
    e2e = await createE2eApp();
  });
  beforeEach(() => e2e.reset());
  afterAll(() => e2e.close());

  it('forbids storing any /v1 answer, errors included', async () => {
    const me = await e2e.client().get('/v1/me');
    expect(me.status).toBe(401);
    expect(me.headers['cache-control']).toBe('no-store');
    expect(me.headers['x-content-type-options']).toBe('nosniff');
  });

  it('still answers 304 to a client that kept the answer itself', async () => {
    const h = await seedHousehold(e2e);
    await createMonth(e2e, h, '2026-11-01');
    const url = monthUrl(h, '2026-11-01');
    const first = await as(e2e, h.fabien).get(url);
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    const again = await as(e2e, h.fabien)
      .get(url)
      .set('If-None-Match', first.headers.etag);
    expect(again.status).toBe(304);
  });
});
