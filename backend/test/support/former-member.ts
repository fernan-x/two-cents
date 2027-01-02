import type { E2eApp } from './e2e-app';
import type { Household } from './planning';
import { as } from './users';

/** Fabien removes Maëlle from the budget; the months Maëlle took part in still list them. */
export async function removeMaelle(e2e: E2eApp, h: Household): Promise<void> {
  const res = await as(e2e, h.fabien).delete(
    `/v1/budgets/${h.budgetId}/members/${h.m}`,
  );
  if (res.status >= 300)
    throw new Error(`remove failed: ${res.status} ${JSON.stringify(res.body)}`);
}
