import { StyleSheet } from 'react-native';

import { Button } from '@/components/form';
import { Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { EmptyNote } from '@/features/mascot/empty-note';

import { useDash } from './context';

/** Why a section is empty and what to do next (FR-026). */
export function EmptySection({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  const { budgetId } = useDash();
  return (
    <Card style={styles.card}>
      <EmptyNote budgetId={budgetId} text={text} />
      {action && onAction ? <Button variant="secondary" label={action} onPress={onAction} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: Spacing.three } });
