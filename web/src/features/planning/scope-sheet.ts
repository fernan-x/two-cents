import type { Scope } from '@two-cents/shared/contracts';
import type { TFunction } from 'i18next';

import type { Dialogs } from '@/components/dialogs';

/**
 * "From this month on" or "this month only" (FR-024), asked when the amounts of a recurring line
 * change. Null when the person cancels.
 */
export const askScope = (dialogs: Dialogs, t: TFunction): Promise<Scope | null> =>
  dialogs.choose<Scope>({
    title: t('planning.scope.title'),
    options: [
      { value: 'from_this_month_on', label: t('planning.scope.fromThisMonthOn') },
      { value: 'this_month_only', label: t('planning.scope.thisMonthOnly') },
    ],
    cancel: t('planning.scope.cancel'),
  });
