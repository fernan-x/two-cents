import type { Figure } from '@two-cents/shared/domain';
import type { useTranslation } from 'react-i18next';

import type { Names } from './context';
import { categoryTitle } from './groups-section';

/** The title of a drill-down: the figure's own label, with whose or what it is. */
export function figureTitle(t: ReturnType<typeof useTranslation>['t'], figure: Figure, names: Names, closed: boolean): string {
  const of = (label: string, membershipId: string | null) => (membershipId ? `${label}, ${names.nameOf(membershipId)}` : label);
  const side = (name: string, s: 'planned' | 'actual') => t(s === 'planned' ? 'dashboard.figures.planned_of' : 'dashboard.figures.actual_of', { name });
  switch (figure.type) {
    case 'left_over':
      return t(closed ? 'dashboard.figures.left_over_final' : 'dashboard.figures.left_over');
    case 'whats_left':
    case 'transfer':
    case 'personal_spent':
      return of(t(`dashboard.figures.${figure.type}`), figure.membershipId);
    case 'group':
      return side(t(`tracking.screen.groups.${figure.group}`), figure.side);
    case 'category':
      return side(categoryTitle(t, names, figure), figure.side);
    case 'savings':
      return of(t(`dashboard.figures.savings_${figure.side}`), figure.membershipId);
    default:
      return t(`dashboard.figures.${figure.type}`);
  }
}

const TYPES: readonly Figure['type'][] = [
  'income', 'other_income', 'planned', 'spent', 'left_over', 'whats_left', 'transfer', 'personal_spent', 'group', 'category', 'unplanned', 'savings',
];

/** Reads the figure back from the screen's address; null when it is not one. */
export function parseFigure(raw: string | undefined): Figure | null {
  try {
    const value = JSON.parse(raw ?? '') as Figure;
    return TYPES.includes(value?.type) ? value : null;
  } catch {
    return null;
  }
}
