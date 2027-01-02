import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { serveWebApp } from '../../src/shared-kernel/infrastructure/http/web-app';
import { createE2eApp, type E2eApp } from '../support/e2e-app';

/** Spec 007 R14: the API and the built web app on one origin. */
describe('serving the web app', () => {
  let e2e: E2eApp;
  let dist: string;
  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), 'two-cents-web-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<title>The app</title>');
    writeFileSync(join(dist, 'sw.js'), '// worker');
    writeFileSync(join(dist, 'manifest.webmanifest'), '{}');
    writeFileSync(join(dist, 'assets', 'index-abc123.js'), '// code');
    writeFileSync(join(dist, 'assets', 'big-abc123.js'), '// big');
    writeFileSync(
      join(dist, 'assets', 'big-abc123.js.br'),
      brotliCompressSync('// big'),
    );
    process.env.WEB_DIST_DIR = dist;
    e2e = await createE2eApp();
  });
  afterAll(async () => {
    delete process.env.WEB_DIST_DIR;
    await e2e.close();
    rmSync(dist, { recursive: true });
  });
  const get = (path: string) => e2e.client().get(path);

  it.each([
    '/',
    '/index.html',
    '/login',
    '/budgets/01a2/months/2026-11-01?month=2026-11-01',
    '/l/reset?t=secret-token-value',
    '/i/ABC123',
  ])('%s is the page of the app, asked for again each time', async (path) => {
    const res = await get(path);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.text).toBe('<title>The app</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('keeps files with a hash for a year, and the worker never', async () => {
    const asset = await get('/assets/index-abc123.js');
    expect(asset.headers['cache-control']).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(asset.headers['content-type']).toMatch(/javascript/);
    expect((await get('/sw.js')).headers['cache-control']).toBe('no-cache');
    const manifest = await get('/manifest.webmanifest');
    expect(manifest.headers['cache-control']).toBe('no-cache');
    expect(manifest.headers['content-type']).toMatch(/manifest\+json/);
  });

  it('sends the compressed copy of a script to browsers that accept it', async () => {
    const ask = (encodings: string) =>
      get('/assets/big-abc123.js?v=1').set('Accept-Encoding', encodings);
    const small = await ask('gzip, br');
    expect(small.headers['content-encoding']).toBe('br');
    expect(small.text).toBe('// big');
    const plain = await ask('gzip');
    expect(plain.headers['content-encoding']).toBeUndefined();
    expect(plain.text).toBe('// big');
    for (const { headers } of [small, plain]) {
      expect(headers['content-type']).toMatch(/javascript/);
      expect(headers['cache-control']).toContain('immutable');
      expect(headers['vary']).toMatch(/Accept-Encoding/i);
      expect(headers['content-security-policy']).toBeDefined();
    }
    const api = await e2e
      .client()
      .get('/v1/me')
      .set('Accept-Encoding', 'gzip, br');
    expect(api.headers['content-encoding']).toBeUndefined();
  });

  it('a file of an older version is missing, not the page', async () => {
    const res = await get('/assets/index-old.js');
    expect(res.status).toBe(404);
    expect(res.text).not.toContain('The app');
    expect(res.headers['cache-control'] ?? '').not.toContain('immutable');
  });

  it.each(['/', '/assets/index-abc123.js'])(
    'protects %s with the security headers',
    async (path) => {
      const { headers } = await get(path);
      expect(headers['referrer-policy']).toBe('no-referrer');
      expect(headers['x-robots-tag']).toBe('noindex');
      expect(headers['x-content-type-options']).toBe('nosniff');
      const policy = headers['content-security-policy'];
      expect(policy).toContain("default-src 'self'");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(policy).toContain("object-src 'none'");
      const scripts = /script-src ([^;]+)/.exec(policy)![1];
      expect(scripts).not.toMatch(/unsafe|\*/);
    },
  );

  it('leaves the API and the phone association files alone', async () => {
    const api = await get('/v1/me');
    expect(api.status).toBe(401);
    expect(api.body.error).toBe('UNAUTHENTICATED');
    expect(api.headers['cache-control']).toBe('no-store');
    expect((await get('/v1/nothing-here')).status).toBe(404);
    const links = await get('/.well-known/apple-app-site-association');
    expect(links.body.applinks).toBeDefined();
    expect((await e2e.client().post('/login')).status).toBe(404);
  });
});

describe('without a built web app', () => {
  it('refuses to start with a folder that holds none', () => {
    const missing = join(tmpdir(), 'two-cents-nothing-here');
    expect(() => serveWebApp({} as never, missing)).toThrow(/WEB_DIST_DIR/);
  });

  it('keeps the pages made for the phone app', async () => {
    const e2e = await createE2eApp();
    try {
      const link = await e2e.client().get('/l/reset');
      expect(link.text).toContain('Two Cents');
      expect(link.headers['content-security-policy']).toBeUndefined();
      expect((await e2e.client().get('/login')).status).toBe(404);
    } finally {
      await e2e.close();
    }
  });
});
