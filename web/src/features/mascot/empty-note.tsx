import { Text } from '@/components/text';

import { Dog } from './dog';
import { useMascot } from './use-mascot';

/** The dog beside an empty state; nothing for someone who turned it off (spec 006 FR-023). */
export function MascotSpot({ budgetId, size = 64 }: { budgetId: string; size?: number }) {
  const mascot = useMascot(budgetId);
  return mascot ? <Dog mood="calm" collar={mascot.collar} size={size} /> : null;
}

/** Why a list is empty. */
export function EmptyNote({ budgetId, text }: { budgetId: string; text: string }) {
  return (
    <div className="flex items-center gap-3">
      <MascotSpot budgetId={budgetId} />
      <Text as="p" color="muted" className="min-w-0 flex-1">
        {text}
      </Text>
    </div>
  );
}
