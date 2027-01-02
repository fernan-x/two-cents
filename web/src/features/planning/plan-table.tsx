import type { MemberSummaryView } from '@two-cents/shared/contracts';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { Amount } from '@/components/amount';
import { Icon } from '@/components/icon';
import { Text } from '@/components/text';
import { PanelLink } from '@/features/dashboard/panel';
import { cn } from '@/lib/cn';

import { LineTitle, MoveButtons } from './line-parts';
import { OverrunBadge } from './overrun-badge';
import { addQuery, memberName, type PlanViewProps } from './plan-sections';
import { formatRate } from './summary-header';

const NAME = 'sticky left-0 z-10 w-[40%] min-w-44 max-w-72 border-t bg-background-element px-3 text-left font-normal';
const CELL = 'min-w-28 border-t px-3 py-2 text-right align-middle';
const GROUP = 'bg-background-selected';
const ACTION = 'inline-flex min-h-11 items-center rounded-sm text-[0.8125rem]/[1.125rem] font-semibold text-primary-text hover:underline';

/**
 * From 1024 px: the plan as a table, one column per member. Line names and the head, with what each
 * member has left, stay in sight; with many members the table scrolls inside its own area, never the page.
 */
export function PlanTable({ detail, summary, sections, incomeAddress, lineAddress, currentLine, toReview, move, moving }: PlanViewProps & { incomeAddress?: string; /** Open in the panel. */ currentLine: string | null }) {
  const { t, i18n } = useTranslation();
  const { currency, members } = detail;
  const { household } = summary;
  const of = (id: string) => summary.members.find((s) => s.membershipId === id);
  const money = (minor: string | undefined) =>
    minor && minor !== '0' ? (
      <Amount minor={minor} currency={currency} type="small" />
    ) : (
      <Text type="small" color="muted">
        –
      </Text>
    );
  const figures = (title: ReactNode, value: (s: MemberSummaryView) => string, total: string, className?: string) => (
    <tr>
      <th scope="row" className={cn(NAME, 'py-2', className)}>
        <Text type="smallBold">{title}</Text>
      </th>
      {members.map((m) => {
        const s = of(m.membershipId);
        return (
          <td key={m.membershipId} className={cn(CELL, className)}>
            <Amount minor={s ? value(s) : '0'} currency={currency} type="smallBold" />
          </td>
        );
      })}
      <td className={cn(CELL, className)}>
        <Amount minor={total} currency={currency} type="smallBold" />
      </td>
    </tr>
  );
  const totals = { personal: 'diMinor', recurring_shared: 'dcrMinor', one_off_shared: 'dceMinor' } as const;

  return (
    // Focusable, so that the keyboard can scroll it.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div role="region" tabIndex={0} aria-label={t('web.planTable')} className="relative max-h-[calc(100dvh-3rem)] overflow-auto overscroll-x-contain rounded-lg bg-background-element shadow-card">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className="sticky top-0 left-0 z-20 bg-background-element px-3 py-3 text-left align-bottom">
              <Text type="small" color="muted">
                {t('planning.summary.whatsLeft')}
              </Text>
            </th>
            {[...members.map((m) => ({ key: m.membershipId, name: memberName(t, detail, m.membershipId), left: of(m.membershipId)?.whatsLeftMinor ?? '0', overrun: of(m.membershipId)?.overrun })), { key: 'all', name: t('planning.summary.household'), left: household.whatsLeftMinor, overrun: false }].map((c) => (
              <th key={c.key} scope="col" className="sticky top-0 z-10 max-w-44 bg-background-element px-3 py-3 text-right align-bottom font-normal">
                <span className="flex flex-col items-end gap-0.5">
                  {c.overrun ? (
                    <span className="whitespace-nowrap">
                      <OverrunBadge />
                    </span>
                  ) : null}
                  <Text type="smallBold" className="max-w-full truncate">
                    {c.name}
                  </Text>
                  <Amount minor={c.left} currency={currency} className="text-lg/6 font-bold" />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {figures(t('planning.summary.income'), (s) => s.countedIncomeMinor, household.countedIncomeMinor)}
          {household.otherIncomeMinor !== '0' ? figures(t('planning.summary.otherIncome'), (s) => s.otherIncomeMinor, household.otherIncomeMinor) : null}
          {incomeAddress ? (
            <tr>
              <td className={cn(NAME, 'border-t-0')}>
                <Link to={incomeAddress} className={ACTION}>
                  {t('planning.month.manageIncomes')}
                </Link>
              </td>
              <td colSpan={members.length + 1} />
            </tr>
          ) : null}
        </tbody>
        {sections.map((section) => {
          const total = summary.members.reduce((sum, s) => sum + (!section.owner || s.membershipId === section.owner ? BigInt(s[totals[section.group]]) : 0n), 0n).toString();
          return (
            <tbody key={section.key}>
              <tr>
                <th scope="rowgroup" className={cn(NAME, GROUP, 'py-1')}>
                  <span className="flex min-h-11 flex-col items-start justify-center">
                    <Text type="smallBold">{section.title}</Text>
                    {section.canAdd && !move ? (
                      <PanelLink to={lineAddress(addQuery(section))} aria-label={t('planning.month.addIn', { group: section.title })} className={ACTION}>
                        {t('planning.month.add')}
                      </PanelLink>
                    ) : null}
                  </span>
                </th>
                {members.map((m) => (
                  <td key={m.membershipId} className={cn(CELL, GROUP)}>
                    {!section.owner || section.owner === m.membershipId ? <Amount minor={of(m.membershipId)?.[totals[section.group]] ?? '0'} currency={currency} type="smallBold" /> : null}
                  </td>
                ))}
                <td className={cn(CELL, GROUP)}>
                  <Amount minor={total} currency={currency} type="smallBold" />
                </td>
              </tr>
              {section.lines.length === 0 && !section.hidden ? (
                <tr>
                  <td className={cn(NAME, 'py-2')}>
                    <Text type="small" color="muted">
                      {t('planning.month.empty')}
                    </Text>
                  </td>
                  <td colSpan={members.length + 1} className="border-t" />
                </tr>
              ) : null}
              {section.lines.map((line, index) => {
                const title = <LineTitle line={line} highlight={toReview.has(line.id)} currency={currency} />;
                const current = line.id === currentLine && GROUP;
                return (
                  <tr key={line.id} className="group">
                    <th scope="row" className={cn(NAME, 'py-0', current)}>
                      <span className="flex min-h-11 items-center gap-2">
                        {move && line.editable ? (
                          <>
                            <span className="min-w-0 flex-1">{title}</span>
                            <MoveButtons label={line.label} first={index === 0} last={index === section.lines.length - 1} disabled={moving} onMove={(delta) => move(section, index, delta)} />
                          </>
                        ) : line.editable ? (
                          <PanelLink to={lineAddress(`lineId=${line.id}`)} className="flex min-h-11 flex-1 items-center gap-2 rounded-sm hover:underline">
                            {title}
                          </PanelLink>
                        ) : (
                          <>
                            <span className="min-w-0 flex-1">{title}</span>
                            <Icon name="lock" size={14} className="shrink-0 text-muted-text" />
                            <span className="sr-only">{t('planning.month.readOnly')}</span>
                          </>
                        )}
                      </span>
                    </th>
                    {members.map((m) => (
                      <td key={m.membershipId} className={cn(CELL, current)}>
                        {money(line.shares.find((s) => s.membershipId === m.membershipId)?.amountMinor)}
                      </td>
                    ))}
                    <td className={cn(CELL, current)}>
                      <Amount minor={line.totalMinor} currency={currency} type="small" className="font-semibold" />
                    </td>
                  </tr>
                );
              })}
              {section.hidden ? (
                <tr>
                  <th scope="row" className={NAME}>
                    <span className="flex min-h-11 items-center gap-2">
                      <Icon name="lock" size={16} className="text-muted-text" />
                      <Text type="row">{t('planning.private')}</Text>
                    </span>
                  </th>
                  {members.map((m) => (
                    <td key={m.membershipId} className={CELL}>
                      {money(m.membershipId === section.owner ? section.hidden!.totalMinor : undefined)}
                    </td>
                  ))}
                  <td className={CELL}>{money(section.hidden.totalMinor)}</td>
                </tr>
              ) : null}
            </tbody>
          );
        })}
        <tfoot>
          <tr>
            <th scope="row" className={cn(NAME, GROUP, 'py-2')}>
              <Text type="smallBold">{t('planning.summary.planned')}</Text>
            </th>
            {members.map((m) => {
              const s = of(m.membershipId);
              return (
                <td key={m.membershipId} className={cn(CELL, GROUP)}>
                  <Amount minor={s ? (BigInt(s.diMinor) + BigInt(s.dcrMinor) + BigInt(s.dceMinor)).toString() : '0'} currency={currency} type="smallBold" />
                </td>
              );
            })}
            <td className={cn(CELL, GROUP)}>
              <Amount minor={household.plannedMinor} currency={currency} type="smallBold" />
            </td>
          </tr>
          {figures(t('planning.summary.transfer'), (s) => s.transferMinor, household.transferMinor)}
          {figures(t('planning.summary.savings'), (s) => s.savingsMinor, household.savingsMinor)}
          <tr>
            <th scope="row" className={cn(NAME, 'py-2')}>
              <Text type="smallBold">{t('planning.summary.savingsRate')}</Text>
            </th>
            {members.map((m) => {
              const rate = of(m.membershipId)?.savingsRatePermille;
              return (
                <td key={m.membershipId} className={CELL}>
                  <Text type="small" color="muted" className="tabular-nums">
                    {rate == null ? '–' : t('planning.summary.savingsRateValue', { value: formatRate(rate, i18n.language) })}
                  </Text>
                </td>
              );
            })}
            <td className={CELL} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
