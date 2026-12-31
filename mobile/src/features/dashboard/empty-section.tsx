import { StyleSheet } from 'react-native';

import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';

/** Why a section is empty and what to do next (FR-026). */
export function EmptySection({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <Card style={styles.card}>
      <ThemedText type="small" themeColor="textSecondary">
        {text}
      </ThemedText>
      {action && onAction ? <Button variant="secondary" label={action} onPress={onAction} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: Spacing.three } });
