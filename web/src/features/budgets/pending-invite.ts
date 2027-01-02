import { normalizeInviteCode } from '@two-cents/shared/domain';

import { storage } from '@/storage/db';

let memory: string | null = null;
let justSignedUp = false;

/**
 * FR-015: an invitation opened while signed out survives sign-up or sign-in, so the person lands on
 * the invitation without reopening the link. Kept in memory and in the browser's storage meanwhile.
 */
export const pendingInvite = {
  async save(code: string): Promise<void> {
    const normalized = normalizeInviteCode(code);
    if (!normalized) return;
    memory = normalized;
    await (await storage()).app.set('pendingInvite', normalized);
  },
  /** The held code, if any (memory first, then storage after a reload). */
  async peek(): Promise<string | null> {
    if (memory) return memory;
    const saved = await (await storage()).app.get('pendingInvite');
    memory = typeof saved === 'string' ? saved : null;
    return memory;
  },
  async clear(): Promise<void> {
    memory = null;
    await (await storage()).app.delete('pendingInvite');
  },
};

/** FR-016a: set by the sign-up flows, read once to show "Vous avez un code d'invitation ?". */
export const signUpPrompt = {
  mark(): void {
    justSignedUp = true;
  },
  consume(): boolean {
    const value = justSignedUp;
    justSignedUp = false;
    return value;
  },
};
