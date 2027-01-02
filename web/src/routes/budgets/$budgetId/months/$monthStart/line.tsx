import type { Group } from '@two-cents/shared/contracts';
import { useOutletContext, useSearchParams } from 'react-router';

import { LinePanel } from '@/features/planning/line-panel';
import type { PlanOutlet } from '@/features/planning/plan-sections';

/** A budget line, over the plan on a phone and beside it on a desktop. */
export default function Line() {
  const plan = useOutletContext<PlanOutlet>();
  const [params] = useSearchParams();
  const lineId = params.get('lineId');
  const group = (['personal', 'recurring_shared', 'one_off_shared'] as Group[]).find((g) => g === params.get('group'));
  const owner = params.get('owner') ?? undefined;
  return <LinePanel key={lineId ?? `new-${group}-${owner}`} {...plan} lineId={lineId} initialGroup={group} initialOwner={owner} />;
}
