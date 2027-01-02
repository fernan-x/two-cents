import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LineView, TransactionHints } from '@two-cents/shared/contracts';
import { useState } from 'react';

import '@/i18n';

import { setWidth } from '../../../test/setup';
import { violations } from '../../../test/axe';

import { AmountKeypad, pressKey, readKeypad, typeAmount } from './amount-keypad';
import { QuickAddForm, type QuickAddResult } from './quick-add-form';
import { fit } from './receipts';

describe('readKeypad (spec 004 FR-003)', () => {
  it.each([
    ['42,3', false, '4230'],
    ['42.3', false, '4230'],
    ['1 042,30', false, '104230'],
    ['20', true, '-2000'],
  ])('%s (refund %s) is %s', (text, refund, minor) => {
    expect(readKeypad(text, 'EUR', refund)).toEqual({ minor, error: null });
  });
  it('refuses invalid, zero and too large amounts', () => {
    expect(readKeypad('12,555', 'EUR', false).error).toBe('invalid');
    expect(readKeypad('0', 'EUR', false).error).toBe('zero');
    expect(readKeypad('1000000,01', 'EUR', false).error).toBe('tooLarge');
    expect(readKeypad('', 'EUR', false)).toEqual({ minor: null, error: null });
  });
});

describe('keys and typing', () => {
  it('builds an amount: one separator, two decimals at most', () => {
    let text = '';
    for (const k of ['4', '2', 'sep', '3', '0', '5']) text = pressKey(text, k, ',', 'EUR');
    expect(text).toBe('42,30');
    expect(pressKey('42,30', 'sep', ',', 'EUR')).toBe('42,30');
    expect(pressKey('42,30', 'del', ',', 'EUR')).toBe('42,3');
    expect(pressKey('', 'sep', ',', 'EUR')).toBe('0,');
    expect(pressKey('0', '7', ',', 'EUR')).toBe('7');
  });
  it.each([
    ['', '12,5', '12,5'],
    ['', '12.5', '12,5'],
    ['', '1 042,30 €', '1042,30'],
    ['12,5', '12,', '12,'],
    ['12,50', '12,505', '12,50'],
    ['12', '12a', '12'],
    ['12,5', '12,5,', '12,5'],
    ['', '', ''],
  ])('"%s" then "%s" gives "%s"', (before, text, after) => expect(typeAmount(before, text, ',', 'EUR')).toBe(after));
});

describe('AmountKeypad', () => {
  function Harness() {
    const [text, setText] = useState('');
    const [refund, setRefund] = useState(false);
    return <AmountKeypad value={text} onChange={setText} refund={refund} onRefundChange={setRefund} currency="EUR" />;
  }
  it('mixes the keys with a keyboard, and names every key', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const amount = screen.getByLabelText('Montant');
    await user.click(amount);
    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    expect(amount).toHaveFocus();
    await user.keyboard('.3');
    expect(amount).toHaveValue('42,3');
    await user.click(screen.getByRole('button', { name: 'Effacer' }));
    await user.click(screen.getByRole('button', { name: 'Effacer' }));
    await user.click(screen.getByRole('button', { name: 'Virgule' }));
    expect(amount).toHaveValue('42,');
    await user.click(screen.getByRole('switch', { name: 'Remboursement' }));
    expect(screen.getByLabelText('Montant, Remboursement')).toBe(amount);
  });
});

it('a photo is at most 1600 px on its longest side, never enlarged', () => {
  expect(fit(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  expect(fit(1000, 4000)).toEqual({ width: 400, height: 1600 });
  expect(fit(300, 200)).toEqual({ width: 300, height: 200 });
});

const ME = '00000000-0000-7000-8000-000000000001';
const PARTNER = '00000000-0000-7000-8000-000000000002';
const line = (id: string, label: string, over: Partial<LineView> = {}): LineView => ({
  id,
  seriesId: `s-${id}`,
  group: 'recurring_shared',
  kind: 'expense',
  label,
  categoryId: null,
  isEnvelope: true,
  subItems: [],
  ownerMembershipId: null,
  isPrivate: false,
  splitMode: 'custom',
  payerMembershipId: null,
  totalMinor: '40000',
  shares: [],
  formula: null,
  position: 0,
  version: 1,
  isException: false,
  usualTotalMinor: null,
  needsReview: false,
  needsIncome: false,
  editable: true,
  ...over,
});
const lines = [
  line('courses', 'Courses'),
  line('carbu', 'Carburant'),
  line('anim', 'Animalerie', { subItems: [{ id: 'croq', label: 'Croquettes', amountMinor: null }] }),
  line('phone-p', 'Forfait partenaire', { group: 'personal', ownerMembershipId: PARTNER, splitMode: null }),
];
const hints: TransactionHints = {
  windowDays: 90,
  labels: [{ normalizedLabel: 'leclerc', seriesId: 's-courses', count: 3, lastUsedAt: '2026-11-10T10:00:00.000Z' }],
  mostUsed: [{ seriesId: 's-carbu', count: 5 }],
  lastMethodByPayer: [],
};

describe('QuickAddForm (spec 004 US1, US4)', () => {
  const open = async (h: TransactionHints | undefined, amount = '5') => {
    const user = userEvent.setup();
    const onSave = vi.fn<(r: QuickAddResult) => void>();
    const { container } = render(
      <QuickAddForm
        currency="EUR"
        me={ME}
        members={[
          { membershipId: ME, displayName: 'Fabien' },
          { membershipId: PARTNER, displayName: 'Maëlle' },
        ]}
        lines={lines}
        hints={h}
        today="2026-11-17"
        onSave={onSave}
      />,
    );
    await user.keyboard(`${amount}{Enter}`);
    return { user, onSave, container };
  };
  const chip = (name: RegExp | string) => screen.getByRole('button', { name });
  const label = () => screen.getByLabelText('Libellé');

  it('with the keyboard alone: amount, Enter, label, Enter; the rest has its defaults (FR-008)', async () => {
    const { user, onSave } = await open(undefined, '42.3');
    expect(label()).toHaveFocus();
    await user.keyboard('Boulangerie{Enter}');
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      body: {
        date: '2026-11-17',
        amountMinor: '4230',
        label: 'Boulangerie',
        payer: { kind: 'member', membershipId: ME },
        paymentMethod: 'personal_card',
        parts: [],
        isShared: false,
        note: null,
        origin: 'quick_add',
      },
      photos: [],
    });
  });

  it('Enter makes a new line in the note, and saves nothing without a label', async () => {
    const { user, onSave } = await open(undefined);
    await user.keyboard('{Enter}');
    await user.type(label(), 'Essence');
    await user.type(screen.getByLabelText('Note'), 'a{Enter}b');
    expect(onSave).not.toHaveBeenCalled();
    await user.click(chip('Enregistrer'));
    expect(onSave.mock.calls[0]![0].body.note).toBe('a\nb');
  });

  it("orders lines by use; other people's come last, with their name, and only when asked (spec 008 FR-012)", async () => {
    // Used the most, and for this very label: still not proposed.
    const { user } = await open({
      ...hints,
      labels: [...hints.labels, { normalizedLabel: 'forfait', seriesId: 's-phone-p', count: 9, lastUsedAt: '2026-11-10T10:00:00.000Z' }],
      mostUsed: [{ seriesId: 's-phone-p', count: 9 }, ...hints.mostUsed],
    });
    await user.type(label(), 'Forfait');
    expect(chip('Aucune')).toHaveAttribute('aria-pressed', 'true');
    await user.clear(label());
    await user.type(label(), 'Leclerc');
    const names = within(screen.getByRole('group', { name: 'Ligne du budget' }))
      .getAllByRole('button')
      .map((b) => b.textContent);
    expect(names.indexOf('Carburant')).toBeLessThan(names.findIndex((n) => n!.startsWith('Courses')));
    expect(screen.queryByText(/Forfait partenaire/)).toBeNull();
    await user.click(chip('Toutes…'));
    const every = within(screen.getByRole('group', { name: 'Ligne du budget' })).getAllByRole('button').map((b) => b.textContent);
    expect(every.slice(-2)).toEqual(['Forfait partenaire · Maëlle', 'Aucune']);
  });

  it("proposes the person whose line it is as payer, until one is chosen (spec 008 FR-011)", async () => {
    const { user, onSave } = await open(undefined);
    const payer = (name: string) => within(screen.getByRole('group', { name: 'Payé par' })).getByRole('button', { name });
    await user.type(label(), 'Forfait');
    await user.click(chip('Toutes…'));
    await user.click(chip('Forfait partenaire · Maëlle'));
    expect(payer('Maëlle')).toHaveAttribute('aria-pressed', 'true');
    await user.click(chip('Enregistrer'));
    expect(onSave.mock.calls[0]![0].body).toMatchObject({ payer: { membershipId: PARTNER }, paymentMethod: 'personal_card', parts: [{ lineId: 'phone-p' }] });
    await user.click(chip('Courses'));
    expect(payer('Fabien')).toHaveAttribute('aria-pressed', 'true');
    await user.click(payer('Compte commun'));
    await user.click(chip('Forfait partenaire · Maëlle'));
    expect(payer('Compte commun')).toHaveAttribute('aria-pressed', 'true');
  });

  it('chooses the suggested line, and reports whether it was kept (FR-011, FR-013)', async () => {
    const { user, onSave } = await open(hints);
    await user.type(label(), 'Inconnu');
    expect(chip('Aucune')).toHaveAttribute('aria-pressed', 'true');
    await user.clear(label());
    await user.type(label(), 'LECLERC ');
    expect(chip(/^Courses/)).toHaveAttribute('aria-pressed', 'true');
    await user.click(chip('Enregistrer'));
    expect(onSave.mock.calls[0]![0].body).toMatchObject({ parts: [{ lineId: 'courses' }], suggestion: 'kept' });
    await user.click(chip('Carburant'));
    await user.click(chip('Enregistrer'));
    expect(onSave.mock.calls[1]![0].body).toMatchObject({ parts: [{ lineId: 'carbu' }], suggestion: 'changed' });
  });

  it('offers sub-items only for lines that have them, and "for the household" without a line', async () => {
    const { user } = await open(undefined);
    expect(screen.getByRole('switch', { name: 'Pour le foyer' })).toBeInTheDocument();
    expect(screen.queryByText('Croquettes')).toBeNull();
    const all = screen.queryByRole('button', { name: 'Toutes…' });
    if (all) await user.click(all);
    await user.click(chip('Animalerie'));
    expect(screen.getByText('Croquettes')).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: 'Pour le foyer' })).toBeNull();
  });

  it('only offers payment methods allowed for the payer (FR-005)', async () => {
    const { user } = await open(undefined);
    expect(screen.queryByText('Carte commune')).toBeNull();
    await user.click(chip('Compte commun'));
    expect(screen.getByText('Carte commune')).toBeInTheDocument();
    expect(screen.queryByText('Titre-restaurant')).toBeNull();
  });

  it.each([375, 1280])('has no accessibility violation at %s px', async (width) => {
    setWidth(width);
    const { container } = await open(hints);
    expect(await violations(container)).toEqual([]);
  });
});
