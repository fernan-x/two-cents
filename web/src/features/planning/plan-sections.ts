import type { Group, LineView, MonthDetail, MonthSummaryView, PrivateAggregateView } from '@two-cents/shared/contracts';
import type { TFunction } from 'i18next';

import type { LineDraft } from './use-live-summary';

/** One group of lines of the plan: a member's own (DI), or a shared one (DCR, DCE). */
export interface PlanSection {
  key: string;
  title: string;
  group: Group;
  /** Membership id, for personal lines. */
  owner?: string;
  lines: LineView[];
  /** Other members' private lines, as one sum in their DI (FR-019). */
  hidden?: PrivateAggregateView;
  canAdd: boolean;
}

export const memberName = (t: TFunction, detail: MonthDetail, id: string): string =>
  detail.members.find((m) => m.membershipId === id)?.displayName ?? t('budgets.anonymousFormerMember');

/** Other members' personal lines are never offered for an expense (spec 004 FR-009); also true offline, when no line can be edited. */
export const isUsable = (detail: MonthDetail, line: LineView): boolean =>
  line.group !== 'personal' || detail.members.some((m) => m.isMe && m.membershipId === line.ownerMembershipId);

/** The plan in the order of the phone app. `draft`: the amounts being typed replace the saved ones. */
export function planSections(t: TFunction, detail: MonthDetail, draft: LineDraft | null = null): PlanSection[] {
  const lines = detail.lines.map((l) =>
    draft?.id === l.id && draft.group === l.group
      ? { ...l, shares: [...draft.shares], totalMinor: draft.shares.reduce((sum, s) => sum + BigInt(s.amountMinor), 0n).toString() }
      : l,
  );
  const of = (group: Group, owner?: string) =>
    lines.filter((l) => l.group === group && (group !== 'personal' || l.ownerMembershipId === owner)).sort((a, b) => a.position - b.position);
  return [
    ...detail.members.map((m) => ({
      key: `personal-${m.membershipId}`,
      title: t('planning.month.personalOf', { name: memberName(t, detail, m.membershipId) }),
      group: 'personal' as const,
      owner: m.membershipId,
      lines: of('personal', m.membershipId),
      hidden: detail.privateAggregates.find((p) => p.membershipId === m.membershipId),
      canAdd: detail.can.editShared && m.isMe,
    })),
    ...(['recurring_shared', 'one_off_shared'] as const).map((group) => ({
      key: group,
      title: t(`planning.groups.${group}`),
      group,
      lines: of(group),
      canAdd: detail.can.editShared,
    })),
  ];
}

/** What the plan page gives to the line panel beside it. */
export interface PlanOutlet {
  budgetId: string;
  monthStart: string;
  detail: MonthDetail;
  /** The amounts being typed: the plan follows them (FR-031). */
  setDraft: (draft: LineDraft | null) => void;
}

/** Props shared by the phone list and the desktop table. */
export interface PlanViewProps {
  detail: MonthDetail;
  summary: MonthSummaryView;
  sections: PlanSection[];
  /** Address of the line panel. */
  lineAddress: (query: string) => string;
  /** Lines shown as "À vérifier". */
  toReview: ReadonlySet<string>;
  /** Set while ordering lines. */
  move: ((section: PlanSection, index: number, delta: -1 | 1) => void) | null;
  moving: boolean;
}
