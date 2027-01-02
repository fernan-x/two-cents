import { useTranslation } from 'react-i18next';

import { Amount } from '@/components/amount';
import { Text } from '@/components/text';
import { Card, SectionHeader } from '@/components/ui';
import { cn } from '@/lib/cn';

import { MoveButtons } from './line-parts';
import { LineRow } from './line-row';
import { addQuery, memberName, type PlanViewProps } from './plan-sections';
import { PrivateRow } from './private-row';

/** Below 1024 px: incomes, then one card per group of lines, as on the phone. */
export function PlanList({ detail, sections, incomeAddress, lineAddress, toReview, move, moving }: PlanViewProps & { incomeAddress?: string }) {
  const { t } = useTranslation();
  const { currency } = detail;
  return (
    <>
      <SectionHeader title={t('planning.month.incomes')} action={incomeAddress ? t('planning.month.manageIncomes') : undefined} to={incomeAddress} />
      <Card className="gap-0 py-2">
        {detail.members.map((m, i) => (
          <div key={m.membershipId} className={cn('flex min-h-11 items-center gap-2 py-2', i > 0 && 'border-t')}>
            <span className="flex min-w-0 flex-1 flex-col">
              <Text type="row">{memberName(t, detail, m.membershipId)}</Text>
              <Text type="small" color="muted">
                {t('planning.month.incomesDetail', { count: detail.incomes.filter((x) => x.membershipId === m.membershipId).length })}
              </Text>
            </span>
            <Amount minor={detail.summary.members.find((s) => s.membershipId === m.membershipId)?.countedIncomeMinor ?? '0'} currency={currency} type="row" />
          </div>
        ))}
      </Card>
      {sections.map((section) => (
        <section key={section.key} className="flex flex-col gap-2">
          <SectionHeader
            title={section.title}
            action={section.canAdd && !move ? t('planning.month.add') : undefined}
            actionLabel={t('planning.month.addIn', { group: section.title })}
            to={lineAddress(addQuery(section))}
            panel
          />
          <Card className="gap-0 py-2">
            {section.lines.length === 0 && !section.hidden ? (
              <Text type="small" color="muted">
                {t('planning.month.empty')}
              </Text>
            ) : null}
            {section.lines.map((line, index) =>
              move && line.editable ? (
                <div key={line.id} className={cn('flex min-h-11 items-center gap-1', index > 0 && 'border-t')}>
                  <Text type="row" className="min-w-0 flex-1 truncate">
                    {line.label}
                  </Text>
                  <MoveButtons label={line.label} first={index === 0} last={index === section.lines.length - 1} disabled={moving} onMove={(delta) => move(section, index, delta)} />
                </div>
              ) : (
                <LineRow key={line.id} line={line} detail={detail} divider={index > 0} highlight={toReview.has(line.id)} to={lineAddress(`lineId=${line.id}`)} />
              ),
            )}
            {section.hidden ? <PrivateRow aggregate={section.hidden} currency={currency} divider={section.lines.length > 0} /> : null}
          </Card>
        </section>
      ))}
    </>
  );
}
