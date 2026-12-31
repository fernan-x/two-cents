import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';

import ReviewScreen from '@/app/(app)/budgets/[budgetId]/months/[monthStart]/review';
import { ApiError } from '@/auth/api-client';
import { BUDGET_ID, FABIEN, freeze, loaded, MAELLE, november, renderWith, serverMonth, START } from '@/features/dashboard/test-utils';

import { dashboardKeys } from '@/features/dashboard/query-keys';
import { planningApi } from '@/features/planning/api';

import { resetRouter } from '../../../test/router-mock';
import { habitsApi } from './api';
import { habitsKeys } from './query-keys';
import { habitsEntry, habitsView } from './test-utils';

jest.mock('expo-router', () => jest.requireActual('../../../test/router-mock'));
jest.mock('@/features/planning/api', () => ({ planningApi: { month: jest.fn(async () => ({ notModified: true })) } }));
jest.mock('@/features/dashboard/api', () => ({ dashboardApi: { month: jest.fn(async () => ({ notModified: true })) } }));
jest.mock('./api', () => ({ habitsApi: { view: jest.fn(), completeReview: jest.fn() } }));

const complete = habitsApi.completeReview as jest.Mock;
const DEC = '2026-12-01';

describe('Monthly review (US2)', () => {
  beforeEach(() => {
    freeze('2026-11-28T10:00:00Z');
    resetRouter({ budgetId: BUDGET_ID, monthStart: START });
    (planningApi.month as jest.Mock).mockImplementation(async () => ({ notModified: true }));
    complete.mockReset().mockResolvedValue(habitsView({ reviewedMonths: [START] }));
  });
  afterEach(async () => {
    await screen.unmount();
    jest.useRealTimers();
    onlineManager.setOnline(true);
  });
  // Maëlle is signed in and owns the private line, to check that it is hidden from its owner too.
  const base = november({ today: '2026-11-28' });
  const input = { ...base, lines: base.lines.map((l) => (l.id === 'Surprise' ? { ...l, ownerMembershipId: MAELLE, shares: { [MAELLE]: 5000n } } : l)) };
  const next = (month: ReturnType<typeof serverMonth> | null = null): [readonly unknown[], unknown] => [habitsKeys.next(BUDGET_ID, DEC), { month }];
  const open = (extra: [readonly unknown[], unknown][] = [next()]) => renderWith(<ReviewScreen />, [...loaded(input), habitsEntry(), ...extra]);
  const press = async (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

  it('goes from what went well to one confirmation that lists every change', async () => {
    await open();
    expect(screen.getByText('Ce qui s’est bien passé')).toBeTruthy();
    expect(screen.getByText('Essence : 30,00 € de reste')).toBeTruthy();
    expect(screen.getByText('12 jours de suite, ensemble')).toBeTruthy();
    await press('Continuer');
    expect(screen.getByText('Restaurant : 30,00 € hors plan')).toBeTruthy();
    expect(screen.getByText('Courses : 20,00 € au-dessus du plan')).toBeTruthy();
    await press('Ajuster Courses pour Décembre 2026');
    await fireEvent.changeText(screen.getByLabelText('Courses'), '450');
    await press('Continuer');
    expect(screen.getByText('Courses : 400,00 € → 450,00 €, à partir de Décembre 2026')).toBeTruthy();
    expect(screen.getByText('Décembre 2026 sera créé à partir de ce mois.')).toBeTruthy();
    expect(screen.getByText('Novembre 2026 sera clôturé.')).toBeTruthy();
    expect(complete).not.toHaveBeenCalled();
    await press('Clôturer le mois');
    await waitFor(() => expect(screen.getByText('Bilan terminé, bravo à vous !')).toBeTruthy());
    expect(complete).toHaveBeenCalledWith(BUDGET_ID, START, {
      tag: '1',
      nextRevision: null,
      adjustments: [{ seriesId: 'Courses', totalMinor: '45000', scope: 'from_this_month_on' }],
    });
  });

  it('never shows a private label, the reader’s own included', async () => {
    await open();
    for (let step = 0; step < 4; step++) {
      expect(screen.queryByText(/Surprise|Bijoutier/)).toBeNull();
      if (step === 0) expect(screen.getByText('Privé : 50,00 € prévus')).toBeTruthy();
      if (step === 2) await press('Voir toutes les lignes');
      expect(screen.queryByText(/Surprise|Bijoutier/)).toBeNull();
      if (step < 3) await press('Continuer');
    }
  });

  it('offers only lines that can be changed, from the next month when it exists', async () => {
    const month = serverMonth(input);
    month.month.revision = '7';
    month.lines = month.lines.map((l) =>
      l.id === 'Courses' ? { ...l, totalMinor: '41000' } : l.ownerMembershipId === FABIEN ? { ...l, editable: false } : l,
    );
    (planningApi.month as jest.Mock).mockImplementation(async (_id, start) => (start === DEC ? { notModified: false, data: month } : { notModified: true }));
    await open([next(month)]);
    await press('Continuer');
    await press('Continuer');
    await press('Voir toutes les lignes');
    expect(screen.queryByLabelText('Escalade')).toBeNull();
    expect(screen.getByLabelText('Loyer')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Courses'), '420');
    await fireEvent(screen.getByLabelText('Courses, Décembre 2026 uniquement'), 'valueChange', true);
    await press('Continuer');
    expect(screen.getByText('Courses : 410,00 € → 420,00 €, Décembre 2026 uniquement')).toBeTruthy();
    expect(screen.queryByText(/sera créé/)).toBeNull();
    await press('Clôturer le mois');
    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(complete.mock.calls[0][2]).toMatchObject({ nextRevision: '7', adjustments: [{ scope: 'this_month_only' }] });
  });

  it('is resumed where it was left', async () => {
    const client = await open();
    await press('Continuer');
    await press('Continuer');
    await fireEvent.changeText(screen.getByLabelText('Courses'), '450');
    const draft = client.getQueryData(habitsKeys.draft(BUDGET_ID, START));
    await screen.unmount();
    await open([next(), [habitsKeys.draft(BUDGET_ID, START), JSON.parse(JSON.stringify(draft))]]);
    expect(screen.getByLabelText('Courses').props.value).toBe('450');
  });

  it('says so when figures changed meanwhile, and keeps the choices', async () => {
    complete.mockRejectedValue(new ApiError('STALE_STATE', 409));
    await open();
    for (let i = 0; i < 3; i++) await press('Continuer');
    await press('Clôturer le mois');
    await waitFor(() => expect(screen.getByText(/Quelqu’un vient de modifier ce budget/)).toBeTruthy());
    expect(screen.queryByText(/bravo/)).toBeNull();
  });

  it('tells the couple when the figures moved under them, and starts from the new ones', async () => {
    const client = await open();
    for (let i = 0; i < 3; i++) await press('Continuer');
    const key = dashboardKeys.month(BUDGET_ID, START);
    await act(async () => void client.setQueryData(key, (d: object) => ({ ...d, tag: '2' })));
    await waitFor(() => expect(screen.getByText(/Les chiffres du mois ont changé/)).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Clôturer le mois' }).props.accessibilityState.disabled).toBe(true);
    await press('Revoir les chiffres');
    expect(screen.getByText('Ce qui s’est bien passé')).toBeTruthy();
    for (let i = 0; i < 3; i++) await press('Continuer');
    await press('Clôturer le mois');
    await waitFor(() => expect(complete.mock.calls[0][2].tag).toBe('2'));
  });

  it('cannot be confirmed offline', async () => {
    onlineManager.setOnline(false);
    await open();
    for (let i = 0; i < 3; i++) await press('Continuer');
    expect(screen.getByRole('button', { name: 'Clôturer le mois' }).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText('Il faut une connexion pour clôturer le mois.')).toBeTruthy();
  });
});
