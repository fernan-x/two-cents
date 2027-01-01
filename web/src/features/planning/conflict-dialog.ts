import type { TFunction } from 'i18next';

import { ApiError } from '@/auth/api-client';
import type { Dialogs } from '@/components/dialogs';

/** The up-to-date resource of a 409 STALE_STATE (FR-034), or null for any other error. */
export function staleCurrent<T extends { version: number }>(error: unknown): T | null {
  if (error instanceof ApiError && error.code === 'STALE_STATE' && error.details.current) return error.details.current as unknown as T;
  return null;
}

/**
 * Someone else saved first (FR-034): show their value next to ours and let the person keep theirs
 * (re-send on top of the new version) or keep the other one (discard the edit).
 */
export async function askConflict(dialogs: Dialogs, t: TFunction, values: { theirs: string; mine: string }): Promise<'mine' | 'theirs'> {
  const mine = await dialogs.confirm({
    title: t('planning.conflict.title'),
    body: t('planning.conflict.body', values),
    confirm: t('planning.conflict.keepMine'),
    cancel: t('planning.conflict.keepTheirs'),
  });
  return mine ? 'mine' : 'theirs';
}
