import { ButtonLink } from '@/components/form';
import { Text } from '@/components/text';
import { Card } from '@/components/ui';

/** Why a section is empty and what to do next (spec 005 FR-026). */
export function EmptySection({ text, action, to }: { text: string; action?: string; to?: string }) {
  return (
    <Card>
      <Text as="p" color="muted">
        {text}
      </Text>
      {action && to ? <ButtonLink variant="secondary" label={action} to={to} /> : null}
    </Card>
  );
}
