import type { E2eApp } from './e2e-app';
import { monthUrl, type Household } from './planning';
import { as, type TestUser } from './users';

export const habitsUrl = (h: Household, rest = 'habits') =>
  `/v1/budgets/${h.budgetId}/${rest}`;

export async function habits(e2e: E2eApp, h: Household, user: TestUser) {
  const res = await as(e2e, user).get(habitsUrl(h));
  if (res.status !== 200)
    throw new Error(`habits failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body;
}

/** A UUID v7 made at `iso`, as the app does on the device. */
let sequence = 0;
export const idMadeAt = (iso: string) => {
  const hex = Date.parse(iso).toString(16).padStart(12, '0');
  const tail = (++sequence).toString(16).padStart(12, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7abc-8def-${tail}`;
};

/** A review request based on what `user` sees now. */
export async function reviewBody(
  e2e: E2eApp,
  h: Household,
  user: TestUser,
  start: string,
  nextStart: string,
  adjustments: object[] = [],
) {
  const month = await as(e2e, user).get(monthUrl(h, start, '/dashboard'));
  const next = await as(e2e, user).get(monthUrl(h, nextStart));
  return {
    tag: month.body.tag,
    nextRevision: next.status === 200 ? next.body.month.revision : null,
    adjustments,
  };
}
