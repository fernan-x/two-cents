import { onlineManager } from '@tanstack/react-query';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Mock } from 'vitest';

import { ApiError } from '@/auth/api-client';
import { budgetDetail } from '@/features/budgets/test-utils';
import { dashboardKeys } from '@/features/dashboard/query-keys';
import { BUDGET_ID, FABIEN, freeze, household, loaded, MAELLE, november, renderAt, serverMonth, START } from '@/features/dashboard/test-utils';
import { planningApi } from '@/features/planning/api';
import ReviewPage from '@/routes/budgets/$budgetId/months/$monthStart/review';

import { violations } from '../../../test/axe';
import { habitsApi } from './api';
import { habitsKeys } from './query-keys';
import { habitsEntry, habitsView } from './test-utils';

vi.mock('@/features/planning/api', () => ({ planningApi: { month: vi.fn() } }));
vi.mock('@/features/dashboard/api', () => ({ dashboardApi: { month: vi.fn(async () => ({ notModified: true })) } }));
vi.mock('./api', () => ({ habitsApi: { view: vi.fn(() => new Promise(() => undefined)), completeReview: vi.fn() } }));

const complete = habitsApi.completeReview as Mock;
const DEC = '2026-12-01';
type Entry = [readonly unknown[], unknown];
const routes = [{ path: '/budgets/:budgetId/months/:monthStart/review', Component: ReviewPage }, { path: '*', element: null }];
// Maëlle is signed in and owns the private line, to check that it is hidden from its owner too.
const base = november({ today: '2026-11-28' });
const input = { ...base, lines: base.lines.map((l) => (l.id === 'Surprise' ? { ...l, ownerMembershipId: MAELLE, shares: { [MAELLE]: 5000n } } : l)) };
const next = (month: ReturnType<typeof serverMonth> | null = null): Entry => [habitsKeys.next(BUDGET_ID, DEC), { month }];
const open = (extra: Entry[] = [next()], detail = household()) => renderAt(routes, `/budgets/${BUDGET_ID}/months/${START}/review`, [...loaded(input), habitsEntry(), ...extra], detail);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
const close = () => screen.getByRole('button', { name: 'Clôturer le mois' });

describe('Monthly review (spec 006 US2)', () => {
  beforeEach(() => {
    freeze('2026-11-28T10:00:00Z');
    (planningApi.month as Mock).mockReset().mockResolvedValue({ notModified: true });
    complete.mockReset().mockResolvedValue(habitsView({ reviewedMonths: [START] }));
  });
  afterEach(() => {
    vi.useRealTimers();
    act(() => onlineManager.setOnline(true));
  });

  it('goes from what went well to one confirmation that lists every change', async () => {
    await open();
    expect(screen.getByRole('heading', { name: 'Ce qui s’est bien passé' })).toBeInTheDocument();
    expect(screen.getByText('Essence : 30,00 € de reste')).toBeInTheDocument();
    expect(screen.getByText('12 jours de suite, ensemble')).toBeInTheDocument();
    await press('Continuer');
    expect(screen.getByRole('heading', { name: 'Ce qui a bougé' })).toHaveFocus();
    expect(screen.getByText('Restaurant : 30,00 € hors plan')).toBeInTheDocument();
    expect(screen.getByText('Courses : 20,00 € au-dessus du plan')).toBeInTheDocument();
    await press('Ajuster Courses pour Décembre 2026');
    type('Courses', '450');
    expect(await violations()).toEqual([]);
    await press('Continuer');
    expect(screen.getByText('Courses : 400,00 € → 450,00 €, à partir de Décembre 2026')).toBeInTheDocument();
    expect(screen.getByText('Décembre 2026 sera créé à partir de ce mois.')).toBeInTheDocument();
    expect(screen.getByText('Novembre 2026 sera clôturé.')).toBeInTheDocument();
    expect(complete).not.toHaveBeenCalled();
    await press('Clôturer le mois');
    await screen.findByText('Bilan terminé, bravo à vous !');
    expect(complete).toHaveBeenCalledWith(BUDGET_ID, START, { tag: '1', nextRevision: null, adjustments: [{ seriesId: 'Courses', totalMinor: '45000', scope: 'from_this_month_on' }] });
  });

  it('never shows a private label, the reader’s own included', async () => {
    await open();
    for (let step = 0; step < 4; step++) {
      expect(screen.queryByText(/Surprise|Bijoutier/)).toBeNull();
      if (step === 0) expect(screen.getByText('Privé : 50,00 € prévus')).toBeInTheDocument();
      if (step === 2) await press('Voir toutes les lignes');
      expect(screen.queryByText(/Surprise|Bijoutier/)).toBeNull();
      if (step < 3) await press('Continuer');
    }
  });

  it('offers only lines that can be changed, from the next month when it exists', async () => {
    const month = serverMonth(input);
    month.month.revision = '7';
    month.lines = month.lines.map((l) => (l.id === 'Courses' ? { ...l, totalMinor: '41000' } : l.ownerMembershipId === FABIEN ? { ...l, editable: false } : l));
    (planningApi.month as Mock).mockImplementation(async (_id, start) => (start === DEC ? { notModified: false, data: month } : { notModified: true }));
    await open([next(month)]);
    await press('Continuer');
    await press('Continuer');
    await press('Voir toutes les lignes');
    expect(screen.queryByRole('textbox', { name: 'Escalade' })).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Loyer' })).toBeInTheDocument();
    type('Courses', '420');
    await userEvent.click(screen.getAllByRole('switch', { name: /Décembre 2026 uniquement/ }).find((s) => s.closest('[aria-label="Courses"]'))!);
    await press('Continuer');
    expect(screen.getByText('Courses : 410,00 € → 420,00 €, Décembre 2026 uniquement')).toBeInTheDocument();
    expect(screen.queryByText(/sera créé/)).toBeNull();
    await press('Clôturer le mois');
    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(complete.mock.calls[0][2]).toMatchObject({ nextRevision: '7', adjustments: [{ scope: 'this_month_only' }] });
  });

  it("names the person beside someone else's line (spec 008 US2)", async () => {
    await open();
    await press('Continuer');
    await press('Continuer');
    await press('Voir toutes les lignes');
    expect(screen.getByRole('textbox', { name: 'Escalade · Fabien' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Loyer' })).toBeInTheDocument();
  });

  it('is resumed where it was left', async () => {
    const { client } = await open();
    await press('Continuer');
    await press('Continuer');
    type('Courses', '450');
    const draft = client.getQueryData(habitsKeys.draft(BUDGET_ID, START));
    cleanup();
    await open([next(), [habitsKeys.draft(BUDGET_ID, START), JSON.parse(JSON.stringify(draft))]]);
    expect(screen.getByRole('textbox', { name: 'Courses' })).toHaveValue('450');
  });

  it('says so when figures changed meanwhile, and keeps the choices', async () => {
    complete.mockRejectedValue(new ApiError('STALE_STATE', 409));
    await open();
    for (let i = 0; i < 3; i++) await press('Continuer');
    await press('Clôturer le mois');
    expect(await screen.findByText(/Quelqu’un vient de modifier ce budget/)).toBeInTheDocument();
    expect(screen.queryByText(/bravo/)).toBeNull();
  });

  it('tells the couple when the figures moved under them, and starts from the new ones', async () => {
    const { client } = await open();
    for (let i = 0; i < 3; i++) await press('Continuer');
    act(() => void client.setQueryData(dashboardKeys.month(BUDGET_ID, START), (d: object) => ({ ...d, tag: '2' })));
    expect(await screen.findByText(/Les chiffres du mois ont changé/)).toBeInTheDocument();
    expect(close()).toBeDisabled();
    await press('Revoir les chiffres');
    expect(screen.getByText('Ce qui s’est bien passé')).toBeInTheDocument();
    for (let i = 0; i < 3; i++) await press('Continuer');
    await press('Clôturer le mois');
    await waitFor(() => expect(complete.mock.calls[0][2].tag).toBe('2'));
  });

  it('cannot be confirmed offline', async () => {
    act(() => onlineManager.setOnline(false));
    await open();
    for (let i = 0; i < 3; i++) await press('Continuer');
    expect(close()).toBeDisabled();
    expect(screen.getByText('Il faut une connexion pour clôturer le mois.')).toBeInTheDocument();
  });

  it('is not for a Viewer', async () => {
    const { router } = await open([next()], { ...budgetDetail('viewer'), members: household().members });
    await waitFor(() => expect(router.state.location.pathname).toBe(`/budgets/${BUDGET_ID}/months/${START}`));
  });
});
