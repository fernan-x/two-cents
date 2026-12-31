import type { Response } from 'express';

/**
 * Answers 304 when `current()` matches `If-None-Match`, so polling stays cheap; otherwise loads the
 * body and sends it with its own tag (spec 003 R4, spec 005 R4).
 */
export async function withEtag<T>(
  res: Response,
  ifNoneMatch: string | undefined,
  current: () => Promise<string | null>,
  load: () => Promise<T>,
  tagOf: (body: T) => string,
): Promise<void> {
  if (ifNoneMatch) {
    const tag = await current();
    if (tag !== null && ifNoneMatch === `"${tag}"`) {
      res.setHeader('ETag', `"${tag}"`);
      res.status(304).end();
      return;
    }
  }
  const body = await load();
  res.setHeader('ETag', `"${tagOf(body)}"`);
  res.setHeader('Cache-Control', 'private, no-cache');
  res.status(200).json(body);
}
