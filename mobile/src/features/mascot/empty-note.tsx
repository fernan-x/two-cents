import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

import { Dog } from './dog';
import { useMascot } from './use-mascot';

/** The dog beside an empty state; nothing for someone who turned it off (FR-023). */
export function MascotSpot({ budgetId, size = 64 }: { budgetId: string; size?: number }) {
  const mascot = useMascot(budgetId);
  return mascot ? <Dog mood="calm" collar={mascot.collar} size={size} /> : null;
}

/** Why a list is empty. */
export function EmptyNote({ budgetId, text }: { budgetId: string; text: string }) {
  return (
    <View style={styles.row}>
      <MascotSpot budgetId={budgetId} />
      <ThemedText themeColor="textSecondary" style={styles.text}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + Spacing.one },
  text: { flex: 1 },
});
