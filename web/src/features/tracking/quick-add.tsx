import { useQueryClient } from '@tanstack/react-query';
import type { BudgetDetail } from '@two-cents/shared/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';

import { ApiError } from '@/auth/api-client';
import { errorMessage } from '@/auth/error-message';
import { Button } from '@/components/form';
import { Icon } from '@/components/icon';
import { Loading } from '@/components/loading';
import { Text } from '@/components/text';
import { useCan } from '@/features/budgets/use-can';
import { PanelLink } from '@/features/dashboard/panel';
import { planningApi } from '@/features/planning/api';
import { useIsOnline } from '@/features/planning/online';
import { planningKeys } from '@/features/planning/query-keys';
import { useMonth } from '@/features/planning/use-month';
import { ResponsivePanel } from '@/layout/responsive-panel';
import { useShortcut } from '@/layout/shortcuts';
import { useUnsavedGuard } from '@/layout/unsaved-guard';

import { newId } from './ids';
import { monthStartOf, todayIn } from './month-of';
import { recordChange } from './mutations';
import { QuickAddForm, type QuickAddResult } from './quick-add-form';
import { useHints } from './use-tracking';

/** Main pages of a budget, where the "+" shows. Forms hide it so it never covers a field. */
const SHOWN_ON = [/^$/, /^\/months$/, /^\/months\/\d{4}-\d{2}-\d{2}$/, /^\/months\/[^/]+\/(tracking|transactions)$/, /^\/months\/[^/]+\/envelope\/[^/]+$/];

/**
 * The "+" and its panel (spec 004 FR-007). The panel is the `add` mark in the address of the page it
 * was opened from: that page stays behind as it was, and Back closes the panel.
 */
export function QuickAdd({ budget }: { budget: BudgetDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const canWrite = useCan(budget.id, 'transactions.write');
  const params = new URLSearchParams(search);
  const open = canWrite && params.has('add');
  params.delete('add');
  const without = params.size ? `?${params}` : '';
  const address = `${pathname}?${without ? `${params}&` : ''}add=1`;

  useShortcut('n', () => void navigate(address, { state: { panel: true }, preventScrollReset: true }), canWrite);
  if (!canWrite) return null;

  const close = () => void ((state as { panel?: boolean } | null)?.panel ? navigate(-1) : navigate(pathname + without, { replace: true, preventScrollReset: true }));
  const shown = SHOWN_ON.some((re) => re.test(pathname.slice(`/budgets/${budget.id}`.length)));
  return (
    <>
      {shown ? (
        <PanelLink
          to={address}
          aria-label={t('tracking.add')}
          className="fixed right-[calc(1rem+env(safe-area-inset-right))] bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 flex size-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-float hover:bg-primary-dark desktop:right-8 desktop:bottom-8">
          <Icon name="plus" size={28} />
        </PanelLink>
      ) : null}
      <ResponsivePanel open={open} onClose={close} title={t('tracking.quickAdd.title')} initialFocus={() => document.querySelector<HTMLElement>('[data-amount]')}>
        <QuickAddContent budget={budget} onDone={close} />
      </ResponsivePanel>
    </>
  );
}

/** Saving never waits for the network: the change is stored here, then sent. */
function QuickAddContent({ budget, onDone }: { budget: BudgetDetail; onDone: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const online = useIsOnline();
  const budgetId = budget.id;
  const today = todayIn(budget.timeZone);
  const [date, setDate] = useState(today);
  const monthStart = monthStartOf(budget, date);
  const month = useMonth(budgetId, monthStart);
  const hints = useHints(budgetId);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [typing, setTyping] = useState(false);
  const release = useUnsavedGuard(typing, (from, to) => from.pathname !== to.pathname || !new URLSearchParams(to.search).has('add'));

  const code = month.error instanceof ApiError ? month.error.code : null;
  const missing = code === 'MONTH_NOT_FOUND';
  const offlineUnknown = !month.data && !missing && (!online || code !== null);

  const createMonth = async () => {
    setCreating(true);
    setError(null);
    try {
      client.setQueryData(planningKeys.month(budgetId, monthStart), await planningApi.createMonth(budgetId, { periodStart: monthStart, source: { kind: 'previous' } }));
    } catch (e) {
      setError(e);
    } finally {
      setCreating(false);
    }
  };

  const save = async ({ body, photos }: QuickAddResult) => {
    const txnId = newId();
    const base = { budgetId, monthStart: monthStartOf(budget, body.date), txnId };
    try {
      await recordChange('create', { ...base, body, currency: budget.currency });
      for (const jpeg of photos) await recordChange('receipt', { ...base, receiptId: newId(), jpeg });
    } catch (e) {
      // Nowhere to keep it (storage full): the form stays with what was typed.
      return setError(e);
    }
    navigator.vibrate?.(10);
    toast(t('tracking.quickAdd.saved'));
    release();
    onDone();
  };

  const mine = (month.data?.members ?? []).find((m) => m.isMe)?.membershipId ?? budget.members.find((m) => m.isMe)?.membershipId ?? '';
  const ready = !!month.data || offlineUnknown;
  return (
    <>
      <div role="status" className="contents">
        {missing ? (
          <div className="flex flex-col gap-2">
            <Text as="h3" type="smallBold">
              {t('tracking.quickAdd.noMonthTitle')}
            </Text>
            <Text as="p">{t('tracking.quickAdd.noMonthBody')}</Text>
            <Button label={t('tracking.quickAdd.createMonth')} loading={creating} onClick={() => void createMonth()} />
          </div>
        ) : null}
        {offlineUnknown ? (
          <Text as="p" type="small" color="muted">
            {t('tracking.quickAdd.unknownOffline')}
          </Text>
        ) : null}
      </div>
      <Text as="p" role="alert" type="small" color="danger" className="empty:hidden">
        {error ? errorMessage(t, error) : null}
      </Text>
      {/* What was typed stays while another month loads. */}
      {ready || date !== today ? (
        <div hidden={missing}>
          <QuickAddForm
            currency={budget.currency}
            me={mine}
            members={month.data?.members ?? budget.members.filter((m) => m.role !== 'viewer')}
            lines={month.data?.lines ?? []}
            hints={hints.data}
            today={today}
            onDateChange={setDate}
            onTyping={setTyping}
            onSave={(result) => void save(result)}
          />
        </div>
      ) : missing ? null : (
        <Loading />
      )}
    </>
  );
}
