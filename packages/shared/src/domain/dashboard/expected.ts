import type { BudgetMonth, LocalDate } from '../budget-month';
import { occurrenceDate, type RecurringRuleShape } from '../tracking/recurring';
import type { Tx } from '../tracking/types';
import type { DashLine, ExpectedPayment } from './types';

export interface ExpectedInput {
  period: BudgetMonth;
  lines: readonly Pick<DashLine, 'id' | 'seriesId' | 'isEnvelope'>[];
  rules: readonly (RecurringRuleShape & { seriesId: string | null })[];
  /** Lines and transactions of the month just before this one. */
  previousLines: readonly { id: string; seriesId: string }[];
  previousTxns: readonly Pick<Tx, 'date' | 'amount' | 'parts'>[];
}

const dayOf = (date: LocalDate) => Number(date.slice(8, 10));

/**
 * When each recurring line should be paid (FR-016): on its active rule's day, else on the day of its
 * first transaction last month, moved into this period. Envelopes are filled bit by bit, so they are
 * only expected when they have a rule.
 */
export function expectedPayments(input: ExpectedInput): ExpectedPayment[] {
  const seriesOf = new Map(input.previousLines.map((l) => [l.id, l.seriesId]));
  const firstPaid = new Map<string, LocalDate>();
  for (const t of input.previousTxns) {
    if (t.amount <= 0n) continue;
    for (const p of t.parts) {
      const series = p.lineId === null ? undefined : seriesOf.get(p.lineId);
      if (series === undefined) continue;
      const known = firstPaid.get(series);
      if (known === undefined || t.date < known) firstPaid.set(series, t.date);
    }
  }

  const out: ExpectedPayment[] = [];
  for (const line of input.lines) {
    const byRule = input.rules
      .filter((r) => r.active && r.seriesId === line.seriesId)
      .map((r) => ({ date: occurrenceDate(r.dayOfMonth, input.period), startsOn: r.startsOn }))
      .filter((r): r is { date: LocalDate; startsOn: LocalDate } => r.date !== null && r.date >= r.startsOn)
      .map((r) => r.date)
      .sort();
    const last = line.isEnvelope ? undefined : firstPaid.get(line.seriesId);
    const expectedOn = byRule[0] ?? (last === undefined ? null : occurrenceDate(dayOf(last), input.period));
    if (expectedOn) out.push({ lineId: line.id, expectedOn });
  }
  return out;
}
