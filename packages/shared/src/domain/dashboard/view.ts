import type { DashboardResult } from './dashboard';
import type { Trends } from './trends';
import type { Alert, DashTx, ExpectedPayment, PrivateFigures } from './types';

/**
 * The dashboard as it travels: integer strings instead of bigint (Principle I). The backend sends
 * it and the app builds the same shape when it recomputes, so screens read one format.
 */
const str = (v: bigint) => v.toString();
const orNull = (v: bigint | null) => (v === null ? null : v.toString());

const txnView = (t: DashTx) => ({
  id: t.id,
  date: t.date,
  label: t.label,
  amountMinor: str(t.amount),
  payer: t.payer,
  lineId: t.parts.find((p) => p.lineId !== null)?.lineId ?? null,
});

const alertView = <A extends Alert>({ amount, ...rest }: A) => ({ ...rest, amountMinor: str(amount) });

export function privateFiguresView(p: PrivateFigures) {
  return {
    membershipId: p.membershipId,
    plannedMinor: str(p.planned),
    plannedTrackedMinor: str(p.plannedTracked),
    actualMinor: orNull(p.actual),
    projectedMinor: str(p.projected),
    savedMinor: str(p.saved),
    plannedSavingsMinor: str(p.plannedSavings),
    expenseActualMinor: str(p.expenseActual),
    spentAllMinor: str(p.spentAll),
    unplannedMinor: str(p.unplanned),
    lineCount: p.lineCount,
    notTrackedCount: p.notTrackedCount,
    savingsNotTrackedCount: p.savingsNotTrackedCount,
    otherParts: p.otherParts.map((o) => ({ lineId: o.lineId, amountMinor: str(o.amount), personalOf: o.personalOf })),
  };
}

export function privateFiguresFrom(v: ReturnType<typeof privateFiguresView>): PrivateFigures {
  return {
    membershipId: v.membershipId,
    planned: BigInt(v.plannedMinor),
    plannedTracked: BigInt(v.plannedTrackedMinor),
    actual: v.actualMinor === null ? null : BigInt(v.actualMinor),
    projected: BigInt(v.projectedMinor),
    saved: BigInt(v.savedMinor),
    plannedSavings: BigInt(v.plannedSavingsMinor),
    expenseActual: BigInt(v.expenseActualMinor),
    spentAll: BigInt(v.spentAllMinor),
    unplanned: BigInt(v.unplannedMinor),
    lineCount: v.lineCount,
    notTrackedCount: v.notTrackedCount,
    savingsNotTrackedCount: v.savingsNotTrackedCount,
    otherParts: v.otherParts.map((o) => ({ lineId: o.lineId, amount: BigInt(o.amountMinor), personalOf: o.personalOf })),
  };
}

export function dashboardFiguresView(
  d: DashboardResult,
  extra: { privates: readonly PrivateFigures[]; expected: readonly ExpectedPayment[] },
) {
  const h = d.figures.household;
  return {
    household: {
      countedIncomeMinor: str(h.countedIncome),
      otherIncomeMinor: str(h.otherIncome),
      plannedMinor: str(h.planned),
      spentMinor: str(h.spent),
      notTrackedCount: h.notTrackedCount,
      leftOverMinor: str(h.leftOver),
      plannedSavingsMinor: str(h.plannedSavings),
      plannedSavingsPermille: h.plannedSavingsPermille,
      savedMinor: str(h.saved),
      savedPermille: h.savedPermille,
      savingsNotTrackedCount: h.savingsNotTrackedCount,
    },
    members: d.figures.members.map((m, i) => {
      const { transfer, recent } = d.members[i];
      return {
        membershipId: m.membershipId,
        countedIncomeMinor: str(m.countedIncome),
        whatsLeftMinor: str(m.whatsLeft),
        overrun: m.overrun,
        transfer: {
          plannedMinor: str(m.transferPlanned),
          doneMinor: transfer ? str(transfer.amount) : null,
          doneAt: transfer?.markedAt ?? null,
        },
        personalSpentMinor: str(m.personalSpent),
        plannedSavingsMinor: str(m.plannedSavings),
        savedMinor: str(m.saved),
        savingsNotTrackedCount: m.savingsNotTrackedCount,
        recent: recent.map(txnView),
      };
    }),
    alerts: d.alerts.map((a) => {
      switch (a.type) {
        case 'negative_plan':
          return alertView(a);
        case 'envelope_over':
        case 'envelope_warning':
          return alertView(a);
        case 'payment_missing':
          return alertView(a);
        case 'unplanned_high':
          return alertView(a);
        case 'balance':
          return alertView(a);
      }
    }),
    envelopes: d.envelopes.map((e) => ({
      lineId: e.lineId,
      label: e.label,
      plannedMinor: str(e.planned),
      spent: str(e.spent),
      remaining: str(e.remaining),
      over: str(e.over),
      progressPermille: e.progressPermille,
      level: e.level,
    })),
    envelopesWithinBudget: d.envelopesWithinBudget,
    groups: d.groups.map(({ group, totals: t }) => ({
      group,
      totals: {
        plannedAll: str(t.plannedAll),
        plannedTracked: str(t.plannedTracked),
        actual: str(t.actual),
        difference: str(t.difference),
        differencePermille: t.differencePermille,
        notTrackedCount: t.notTrackedCount,
      },
    })),
    categories: d.categories.map((c) => ({
      kind: c.kind,
      categoryId: c.categoryId,
      plannedMinor: str(c.planned),
      actualMinor: str(c.actual),
      notTrackedCount: c.notTrackedCount,
    })),
    unplanned: { amountMinor: str(d.unplanned.amount), permille: d.unplanned.permille, top: d.unplanned.top.map(txnView) },
    recent: d.recent.map(txnView),
    privates: extra.privates.map(privateFiguresView),
    expected: extra.expected.map((e) => ({ lineId: e.lineId, expectedOn: e.expectedOn })),
  };
}

export const trendsFiguresView = (t: Trends) => ({
  months: t.months.map((m) => ({
    monthStart: m.start,
    monthEnd: m.end,
    status: m.status,
    plannedMinor: str(m.planned),
    spentMinor: str(m.spent),
    countedIncomeMinor: str(m.countedIncome),
    savedMinor: str(m.saved),
  })),
  changes: t.changes.map((c) => ({
    categoryId: c.categoryId,
    currentMinor: str(c.current),
    previousMinor: str(c.previous),
    permille: c.permille,
  })),
  comparedDays: t.comparedDays,
});
