import { ButtonLink } from '@/components/form';
import { Card } from '@/components/ui';
import { EmptyNote } from '@/features/mascot/empty-note';

import { useDash } from './context';

/** Why a section is empty and what to do next (spec 005 FR-026). */
export function EmptySection({ text, action, to }: { text: string; action?: string; to?: string }) {
  const { budgetId } = useDash();
  return (
    <Card>
      <EmptyNote budgetId={budgetId} text={text} />
      {action && to ? <ButtonLink variant="secondary" label={action} to={to} /> : null}
    </Card>
  );
}
