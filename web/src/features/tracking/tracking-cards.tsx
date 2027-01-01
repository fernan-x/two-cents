import type { LineTrackingView, TotalsView, TrackingView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';

import { Amount } from '@/components/amount';
import { Button } from '@/components/form';
import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/text';
import { Card, ProgressBar, type Tone } from '@/components/ui';
import { formatMinor } from '@/features/budgets/format';
import { PanelLink } from '@/features/dashboard/panel';
import { cn } from '@/lib/cn';

/** 825 → "82,5 %". Integer thousandths only, no money involved. */
export function formatPermille(permille: number, language: string): string {
  return new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'fr-FR', { style: 'percent', maximumFractionDigits: 1 }).format(permille / 1000);
}

/** A state shown by icon and text, never color alone (Principle VIII). */
export function StateBadge({ icon, tone, label }: { icon: IconName; tone: Tone; label: string }) {
  const [background, foreground] =
    tone === 'danger' ? ['bg-danger-background', 'text-danger'] : tone === 'warning' ? ['bg-warning-background', 'text-warning'] : ['bg-tint', 'text-primary'];
  return (
    <span className={cn('inline-flex items-center gap-1 self-start rounded-full px-2 py-0.5', background)}>
      <Icon name={icon} size={14} className={foreground} />
      <Text type="smallBold" color={tone === 'warning' ? 'warning' : 'text'}>
        {label}
      </Text>
    </span>
  );
}

/** "En attente de synchro" on what the server has not confirmed yet (US3). */
export function SyncBadge() {
  const { t } = useTranslation();
  return <StateBadge icon="clock" tone="primary" label={t('tracking.pending')} />;
}

const between = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1';

/** One envelope (FR-026): spent and remaining, a bar, a warning above 80 %, an overrun above 100 %. */
export function EnvelopeCard({ label, line, currency, to, current = false }: { label: string; line: LineTrackingView; currency: string; to?: string; current?: boolean }) {
  const { t, i18n } = useTranslation();
  const env = line.envelope!;
  const money = (m: string) => formatMinor(m, currency, i18n.language);
  const content = (
    <>
      <span className={between}>
        <Text type="smallBold" className="min-w-0 break-words">
          {label}
        </Text>
        {env.level === 'over' ? (
          <StateBadge icon="alert" tone="danger" label={t('tracking.overBy', { amount: money(env.over) })} />
        ) : env.level === 'warning' ? (
          <StateBadge icon="alert" tone="warning" label={t('tracking.warning', { percent: formatPermille(env.progressPermille, i18n.language) })} />
        ) : null}
      </span>
      <ProgressBar value={env.progressPermille / 1000} tone={env.level === 'over' ? 'danger' : env.level === 'warning' ? 'warning' : 'success'} height={8} />
      <span className={between}>
        <Text type="small" color="muted">
          {t('tracking.screen.spentOf', { spent: money(env.spent), planned: money(line.planned) })}
        </Text>
        <Text type="small">{t('tracking.screen.remaining', { amount: money(env.remaining) })}</Text>
      </span>
    </>
  );
  if (!to) return <Card>{content}</Card>;
  return (
    <PanelLink to={to} aria-current={current || undefined} className={cn('flex flex-col gap-3 rounded-lg bg-background-element p-4 shadow-card hover:bg-background-selected', current && 'bg-background-selected')}>
      {content}
    </PanelLink>
  );
}

/** Planned, actual and difference of one line; "Non suivi" and "Payé comme prévu" without transactions (FR-023, FR-025). */
export function TrackingRow({
  label,
  line,
  currency,
  sending = false,
  onPaidAsPlanned,
}: {
  label: string;
  line: Pick<LineTrackingView, 'planned' | 'actual' | 'difference' | 'differencePermille'>;
  currency: string;
  /** "Payé comme prévu" was pressed and is not on the server yet. */
  sending?: boolean;
  onPaidAsPlanned?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { difference } = line;
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t py-2">
      <span className="flex min-w-0 flex-1 basis-32 flex-col">
        <Text className="break-words">{label}</Text>
        <Text type="small" color="muted">
          {t('tracking.screen.planned')} {formatMinor(line.planned, currency, i18n.language)}
        </Text>
      </span>
      <span className="flex flex-col items-end gap-1 [&>*]:self-end">
        {line.actual !== null ? (
          <>
            <Amount minor={line.actual} currency={currency} type="smallBold" />
            {difference !== null && difference !== '0' ? (
              <Text type="small" color={difference.startsWith('-') ? 'muted' : 'text'}>
                {difference.startsWith('-') ? '' : '+'}
                {formatMinor(difference, currency, i18n.language)}
                {line.differencePermille !== null ? ` (${formatPermille(line.differencePermille, i18n.language)})` : ''}
              </Text>
            ) : null}
          </>
        ) : sending ? (
          <SyncBadge />
        ) : (
          <>
            <StateBadge icon="clock" tone="primary" label={t('tracking.notTracked')} />
            {onPaidAsPlanned ? <Button label={t('tracking.paidAsPlanned')} aria-label={`${t('tracking.paidAsPlanned')}, ${label}`} variant="link" className="px-1 text-sm/5" onClick={onPaidAsPlanned} /> : null}
          </>
        )}
      </span>
    </li>
  );
}

/** Planned, actual, and how many lines are not tracked, for a group or the month. */
export function TotalsSummary({ title, heading = 'h3', totals, currency }: { title: string; heading?: 'h2' | 'h3'; totals: TotalsView; currency: string }) {
  const { t, i18n } = useTranslation();
  const money = (m: string) => formatMinor(m, currency, i18n.language);
  return (
    <div className="flex flex-col gap-1 py-1">
      <Text as={heading} type="smallBold">
        {title}
      </Text>
      <p className={between}>
        <Text type="small" color="muted">
          {t('tracking.screen.planned')} {money(totals.plannedAll)}
        </Text>
        <Text type="small">
          {t('tracking.screen.actual')} {money(totals.actual)}
        </Text>
      </p>
      {totals.notTrackedCount > 0 ? (
        <Text as="p" type="small" color="muted">
          {t('tracking.screen.notTrackedCount', { count: totals.notTrackedCount })}
        </Text>
      ) : null}
    </div>
  );
}

type Balance = TrackingView['balances'][number];

/** Who owes whom this month (US6, FR-030), with "Marquer comme réglé". */
export function BalanceCard({ balances, nameOf, currency, busy, onSettle }: { balances: readonly Balance[]; nameOf: (membershipId: string) => string; currency: string; busy: boolean; onSettle?: (b: Balance) => void }) {
  const { t, i18n } = useTranslation();
  return (
    <Card>
      <Text as="h2" type="smallBold">
        {t('tracking.balance.title')}
      </Text>
      {balances.length === 0 ? <Text>{t('tracking.balance.settled')}</Text> : null}
      {balances.map((b) => {
        const sentence = t('tracking.balance.owes', { from: nameOf(b.from), to: nameOf(b.to), amount: formatMinor(b.amountMinor, currency, i18n.language) });
        return (
          <div key={`${b.from}-${b.to}`} className="flex flex-col gap-2">
            <Text>{sentence}</Text>
            {onSettle ? <Button label={t('tracking.balance.markSettled')} aria-label={balances.length > 1 ? `${t('tracking.balance.markSettled')}, ${sentence}` : undefined} variant="secondary" loading={busy} onClick={() => onSettle(b)} /> : null}
          </div>
        );
      })}
    </Card>
  );
}

/** Meal vouchers left per member (US7, FR-033); too many spent shows an icon and words. */
export function VoucherCard({ vouchers, nameOf, currency }: { vouchers: TrackingView['vouchers']; nameOf: (membershipId: string) => string; currency: string }) {
  const { t, i18n } = useTranslation();
  const shown = vouchers.filter((v) => v.incomeMinor !== '0' || v.spentMinor !== '0');
  const money = (m: string) => formatMinor(m, currency, i18n.language);
  if (shown.length === 0) return null;
  return (
    <Card>
      <Text as="h2" type="smallBold">
        {t('tracking.vouchers.title')}
      </Text>
      {shown.map((v) => (
        <div key={v.membershipId} className={between}>
          <Text>{nameOf(v.membershipId)}</Text>
          {v.remainingMinor.startsWith('-') ? (
            <StateBadge icon="alert" tone="danger" label={t('tracking.vouchers.over', { amount: money(v.remainingMinor.slice(1)) })} />
          ) : (
            <Text>{t('tracking.vouchers.remaining', { amount: money(v.remainingMinor) })}</Text>
          )}
        </div>
      ))}
      {shown.some((v) => v.incomeMinor === '0') ? (
        <Text type="small" color="muted">
          {t('tracking.vouchers.noIncome')}
        </Text>
      ) : null}
    </Card>
  );
}
