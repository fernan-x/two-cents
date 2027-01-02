import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/**
 * Only our own origin, plus the sign-in windows of Apple and Google. Styles may be inline: the
 * scroll lock of dialogs and the toasts add a <style>; scripts may not.
 */
const SECURITY_POLICY = Object.entries({
  'default-src': "'self'",
  'script-src':
    "'self' https://accounts.google.com/gsi/client https://appleid.cdn-apple.com",
  'style-src': "'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  'img-src': "'self' blob: data:",
  'connect-src':
    "'self' https://accounts.google.com/gsi/ https://appleid.apple.com",
  'frame-src': 'https://accounts.google.com/gsi/ https://appleid.apple.com',
  'object-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'self'",
  'frame-ancestors': "'none'",
})
  .map(([name, value]) => `${name} ${value}`)
  .join('; ');

const ours = (path: string) => !/^\/(v1|\.well-known)(\/|$)/i.test(path);

/**
 * Serves the built web app for every address outside the API (spec 007 R14), in place of the pages
 * shown to phones at /l and /i. Runs before the request log, so link tokens are not written there.
 */
export function serveWebApp(app: NestExpressApplication, folder: string): void {
  const dist = resolve(folder);
  const page = join(dist, 'index.html');
  if (!existsSync(page))
    throw new Error(`WEB_DIST_DIR: no built web app in ${dist}`);

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (ours(req.path)) {
      res.setHeader('Content-Security-Policy', SECURITY_POLICY);
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('X-Robots-Tag', 'noindex');
    }
    next();
  });
  // The compressed copy made by the build. Never for the API: with its secrets, sizes would tell.
  app.use('/assets', (req: Request, res: Response, next: NextFunction) => {
    const type = /^\/[\w.-]+\.(js|css)$/.exec(req.path)?.[1];
    if (!type || !existsSync(join(dist, 'assets', `${req.path}.br`)))
      return next();
    res.vary('Accept-Encoding');
    if (req.acceptsEncodings('br')) {
      res.type(type);
      res.setHeader('Content-Encoding', 'br');
      req.url = `${req.path}.br`;
    }
    next();
  });
  app.useStaticAssets(dist, {
    index: false,
    redirect: false,
    setHeaders: (res: Response, path: string) =>
      res.setHeader(
        'Cache-Control',
        // Their name changes with their content.
        path.startsWith(join(dist, 'assets') + sep)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      ),
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const reading = req.method === 'GET' || req.method === 'HEAD';
    // A missing file is an error: a page in its place would be run as a script.
    if (!reading || !ours(req.path) || req.path.startsWith('/assets/'))
      return next();
    res.sendFile(page, {
      cacheControl: false,
      headers: { 'Cache-Control': 'no-cache' },
    });
  });
}
