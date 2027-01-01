import type { Storage } from './db';

/**
 * What leaves the browser, and when (data-model.md "Erasure", FR-032). Callers also empty what is
 * in memory and tell the other tabs.
 */

/** Sign-out and account deletion. */
export async function eraseEverything(db: Storage): Promise<void> {
  await Promise.all([db.app.clear(), db.queries.clear(), db.outbox.clear()]);
}

/** The server ended the session: unsent expenses wait for the same member to sign in again. */
export async function eraseSession(db: Storage): Promise<void> {
  await Promise.all([db.app.delete('me'), db.queries.clear()]);
}

/** Loss of access to a budget. The caller has told the member about unsent expenses. */
export async function eraseBudget(db: Storage, budgetId: string): Promise<void> {
  await Promise.all([db.queries.deleteBudget(budgetId), db.outbox.deleteBudget(budgetId)]);
}
