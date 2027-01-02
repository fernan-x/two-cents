import type { Group, LineView, MonthDetail, MonthSummaryView, PrivateAggregateView } from '@two-cents/shared/contracts';
import type { TFunction } from 'i18next';

import type { LineDraft } from './use-live-summary';

/** Query of the form that adds a line to a section. */
export const addQuery = (section: PlanSection) => `group=${section.group}${section.owner ? `&owner=${section.owner}` : ''}`;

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

/** Lines an expense may use: all those shown, except a former member's (spec 008 FR-010). Also true offline, when no line can be edited. */
export const isUsable = (detail: MonthDetail, line: LineView): boolean =>
  line.group !== 'personal' || detail.members.some((m) => !m.formerMember && m.membershipId === line.ownerMembershipId);

/** The name of the person concerned when it is not me: shown wherever their item is changed (spec 008 FR-015). */
export const otherName = (t: TFunction, detail: MonthDetail, owner: string | null | undefined): string | null =>
  !owner || detail.members.some((m) => m.isMe && m.membershipId === owner) ? null : memberName(t, detail, owner);

/** "Sport", or "Sport · Maëlle" for someone else's personal line. */
export const ownedLabel = (t: TFunction, detail: MonthDetail, line: LineView): string => {
  const name = otherName(t, detail, line.ownerMembershipId);
  return name ? t('planning.ownedLabel', { label: line.label, name }) : line.label;
};

/** The lines an expense may use, other people's last. */
export const usableLines = (detail: MonthDetail): LineView[] => {
  const rank = (l: LineView) => (l.ownerMembershipId && !detail.members.some((m) => m.isMe && m.membershipId === l.ownerMembershipId) ? 1 : 0);
  return detail.lines.filter((l) => isUsable(detail, l)).sort((a, b) => rank(a) - rank(b));
};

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
      canAdd: detail.can.editShared && !m.formerMember,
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
