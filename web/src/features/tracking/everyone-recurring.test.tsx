import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { budgetKeys } from '@/features/budgets/query-keys';
import { BUDGET_ID, FABIEN, freeze, household, november, serverMonth, START } from '@/features/dashboard/test-utils';
import { planningKeys } from '@/features/planning/query-keys';
import { queryClient } from '@/query-client';

import { fakeApi, showAs } from '../../../test/app';

import { trackingKeys } from './query-keys';

beforeEach(() => freeze('2026-11-12T10:00:00Z'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("a recurring expense on someone else's line: named, paid by them unless chosen (spec 008 US3)", async () => {
  const sent: unknown[] = [];
  fakeApi({ [`POST /v1/budgets/${BUDGET_ID}/recurring-transactions`]: (body) => (sent.push(body), { status: 500, body: {} }) });
  showAs({}, `/budgets/${BUDGET_ID}/recurring/edit`);
  act(() => {
    queryClient.setQueryData(budgetKeys.detail(BUDGET_ID), household());
    queryClient.setQueryData(planningKeys.month(BUDGET_ID, START), serverMonth(november()));
    queryClient.setQueryData(trackingKeys.recurring(BUDGET_ID), { rules: [] });
  });
  const user = userEvent.setup();
  const payer = async (name: string) => within(await screen.findByRole('group', { name: 'Payé par' })).getByRole('button', { name });
  expect(await payer('Compte commun')).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', { name: 'Escalade · Fabien' }));
  expect(await payer('Fabien')).toHaveAttribute('aria-pressed', 'true');
  await user.type(screen.getByLabelText('Libellé'), 'Club');
  await user.type(screen.getByLabelText(/^Montant/), '30');
  await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(sent).toMatchObject([{ seriesId: 'Escalade', payer: { kind: 'member', membershipId: FABIEN } }]));
  await user.click(await payer('Compte commun'));
  await user.click(screen.getByRole('button', { name: 'Loyer' }));
  await user.click(screen.getByRole('button', { name: 'Escalade · Fabien' }));
  expect(await payer('Compte commun')).toHaveAttribute('aria-pressed', 'true');
});
