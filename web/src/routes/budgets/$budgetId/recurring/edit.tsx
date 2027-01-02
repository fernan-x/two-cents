import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MonthDetail, PaymentMethod, RecurringRuleView } from '@two-cents/shared/contracts';
import { type Payer, validatePayment } from '@two-cents/shared/domain';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useParams } from 'react-router';
import { toast } from 'sonner';

import { errorMessage } from '@/auth/error-message';
import { useDialogs } from '@/components/dialogs';
import { Button, ErrorBanner, TextField } from '@/components/form';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { CircleIconButton } from '@/components/ui';
import { SwitchRow } from '@/components/ui/switch';
import { formatMinor } from '@/features/budgets/format';
import { useBudget, useCan } from '@/features/budgets/use-can';
import { useClose } from '@/features/dashboard/panel';
import { AmountField, amountInputText, readAmount } from '@/features/planning/amount-field';
import { askConflict, staleCurrent } from '@/features/planning/conflict-dialog';
import { memberName, otherName, ownedLabel, usableLines } from '@/features/planning/plan-sections';
import { useMonth } from '@/features/planning/use-month';
import { trackingApi } from '@/features/tracking/api';
import { trackingKeys } from '@/features/tracking/query-keys';
import { Chip, ChipRow } from '@/features/tracking/quick-add-form';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { useUnsavedGuard } from '@/layout/unsaved-guard';
import { onSubmit } from '@/lib/on-submit';

const METHODS: PaymentMethod[] = ['personal_card', 'joint_card', 'meal_voucher', 'cash', 'transfer'];
const allowed = (payer: Payer, method: PaymentMethod) => {
  try {
    validatePayment(payer, method);
    return true;
  } catch {
    return false;
  }
};

/** Create or edit a recurring expense (spec 004 US8, FR-035): changes only affect what comes next. */
export default function RecurringEdit() {
  const { t } = useTranslation();
  const budgetId = useParams().budgetId!;
  const ruleId = new URLSearchParams(useLocation().search).get('ruleId');
  const root = `/budgets/${budgetId}/recurring`;
  const close = useClose(root);
  const canWrite = useCan(budgetId, 'transactions.write');
  const budget = useBudget(budgetId).data;
  const month = useMonth(budgetId, budget?.currentMonth.start ?? '', { enabled: !!budget });
  const rules = useQuery({ queryKey: trackingKeys.recurring(budgetId), queryFn: () => trackingApi.recurring(budgetId) });
  const rule = rules.data?.rules.find((r) => r.id === ruleId);
  if (!budget) return null;
  if (!canWrite) return <Navigate to={root} replace />;
  if (month.data && (!ruleId || rule)) return <Editor key={ruleId ?? 'new'} budgetId={budgetId} startsOn={budget.currentMonth.start} month={month.data} current={rule} close={close} />;
  const error = month.error ?? rules.error;
  return (
    <ResponsivePanel open onClose={close} title={t('tracking.recurring.edit')} desktop="beside">
      {error ? <ErrorBanner message={errorMessage(t, error)} /> : ruleId && rules.data ? <ErrorBanner message={t('errors.NOT_FOUND')} /> : <Loading />}
    </ResponsivePanel>
  );
}

function Editor({ budgetId, startsOn, month, current, close }: { budgetId: string; startsOn: string; month: MonthDetail; current: RecurringRuleView | undefined; close: () => void }) {
  const { t, i18n } = useTranslation();
  const dialogs = useDialogs();
  const client = useQueryClient();
  const { currency } = month;
  // As it was when opened: a partner's change is asked about, not overwritten.
  const [rule] = useState(current);
  const [label, setLabel] = useState(rule?.label ?? '');
  const [amount, setAmount] = useState(rule ? amountInputText(rule.amountMinor, i18n.language) : '');
  const [day, setDay] = useState(rule?.dayOfMonth ?? 5);
  const [chosenPayer, setPayer] = useState<Payer | null>(rule?.payer ?? null);
  const [method, setMethod] = useState<PaymentMethod>(rule?.paymentMethod ?? 'transfer');
  const [seriesId, setSeriesId] = useState<string | null>(rule?.seriesId ?? null);
  const [active, setActive] = useState(rule?.active ?? true);
  // Someone else's line: they are proposed as payer, until one is chosen (spec 008 FR-011).
  const owner = month.lines.find((l) => l.seriesId === seriesId)?.ownerMembershipId;
  const payer: Payer = chosenPayer ?? (owner && otherName(t, month, owner) ? { kind: 'member', membershipId: owner } : { kind: 'joint' });
  const values = JSON.stringify([label, amount, day, payer, method, seriesId, active]);
  const [opened] = useState(values);
  const release = useUnsavedGuard(values !== opened);

  const minor = readAmount(amount, currency).minor;
  const valid = !!minor && minor !== '0' && label.trim().length > 0;
  const lines = usableLines(month).filter((l) => l.group !== 'one_off_shared');
  const usedMethod = allowed(payer, method) ? method : payer.kind === 'joint' ? 'transfer' : 'personal_card';

  const save = useMutation({
    mutationFn: (version?: number) => {
      const body = { label: label.trim(), amountMinor: minor!, dayOfMonth: day, payer, paymentMethod: usedMethod, seriesId };
      return rule
        ? trackingApi.patchRecurring(budgetId, rule.id, { ...body, expectedVersion: version ?? rule.version, active })
        : trackingApi.createRecurring(budgetId, { ...body, startsOn });
    },
  });
  const remove = useMutation({ mutationFn: () => trackingApi.deleteRecurring(budgetId, rule!.id, rule!.version) });
  const busy = save.isPending || remove.isPending;

  const done = (saved = true) => {
    void client.invalidateQueries({ queryKey: trackingKeys.recurring(budgetId) });
    release();
    if (saved) toast(t('web.saved'));
    close();
  };
  const send = async (version?: number): Promise<void> => {
    try {
      await save.mutateAsync(version);
      done();
    } catch (e) {
      const theirs = staleCurrent<RecurringRuleView>(e);
      if (!theirs) return;
      const text = (name: string, value: string) => `${name} ${formatMinor(value, currency, i18n.language)}`;
      if ((await askConflict(dialogs, t, { theirs: text(theirs.label, theirs.amountMinor), mine: text(label.trim(), minor!) })) === 'mine') return send(theirs.version);
      done(false);
    }
  };
  const confirmRemove = async () => {
    if (!(await dialogs.confirm({ title: t('tracking.recurring.delete'), body: rule!.label, confirm: t('tracking.recurring.delete'), destructive: true }))) return;
    remove.mutate(undefined, { onSuccess: () => done(false) });
  };
  const error = (staleCurrent(save.error) ? null : save.error) ?? remove.error;
  return (
    <ResponsivePanel open onClose={close} title={t(rule ? 'tracking.recurring.edit' : 'tracking.recurring.add')} desktop="beside">
      <form noValidate onSubmit={onSubmit(() => valid && !busy && void send())} className="flex flex-col gap-4">
        <TextField label={t('tracking.quickAdd.label')} value={label} onChangeText={setLabel} maxLength={60} autoComplete="off" />
        <AmountField label={`${t('tracking.quickAdd.amount')} (${currency})`} currency={currency} value={amount} onChange={setAmount} />
        <div role="group" aria-label={t('tracking.recurring.day')} className="flex flex-col gap-2">
          <Text type="smallBold">{t('tracking.recurring.day')}</Text>
          <div className="flex items-center gap-2">
            <CircleIconButton icon="minus" label={t('web.previousDay')} disabled={day <= 1} onClick={() => setDay(day - 1)} />
            <Text role="status" className="min-w-12 text-center text-xl tabular-nums">
              {day}
            </Text>
            <CircleIconButton icon="plus" label={t('web.nextDay')} disabled={day >= 31} onClick={() => setDay(day + 1)} />
          </div>
          <Text type="small" color="muted">
            {t('tracking.recurring.dayHint')}
          </Text>
        </div>
        <ChipRow title={t('tracking.quickAdd.payer')}>
          <Chip label={t('tracking.jointAccount')} selected={payer.kind === 'joint'} onClick={() => setPayer({ kind: 'joint' })} />
          {month.members.map((m) => (
            <Chip key={m.membershipId} label={memberName(t, month, m.membershipId)} selected={payer.kind === 'member' && payer.membershipId === m.membershipId} onClick={() => setPayer({ kind: 'member', membershipId: m.membershipId })} />
          ))}
        </ChipRow>
        <ChipRow title={t('tracking.quickAdd.method')}>
          {METHODS.filter((m) => allowed(payer, m)).map((m) => (
            <Chip key={m} label={t(`tracking.methods.${m}`)} selected={usedMethod === m} onClick={() => setMethod(m)} />
          ))}
        </ChipRow>
        <ChipRow title={t('tracking.recurring.line')}>
          <Chip label={t('tracking.quickAdd.noLine')} selected={seriesId === null} onClick={() => setSeriesId(null)} />
          {lines.map((l) => (
            <Chip key={l.id} label={ownedLabel(t, month, l)} selected={seriesId === l.seriesId} onClick={() => setSeriesId(l.seriesId)} />
          ))}
        </ChipRow>
        {rule ? <SwitchRow label={t('tracking.recurring.active')} hint={active ? undefined : t('tracking.recurring.paused')} checked={active} onChange={setActive} /> : null}
        <div className="flex flex-col gap-3 bg-background desktop:sticky desktop:-bottom-6 desktop:-mx-6 desktop:px-6 desktop:py-3">
          <ErrorBanner message={error ? errorMessage(t, error) : null} />
          <Button type="submit" label={t('tracking.recurring.save')} loading={save.isPending} disabled={!valid || busy} />
        </div>
        {rule ? <Button label={t('tracking.recurring.delete')} variant="danger" loading={remove.isPending} disabled={busy} onClick={() => void confirmRemove()} /> : null}
      </form>
    </ResponsivePanel>
  );
}
