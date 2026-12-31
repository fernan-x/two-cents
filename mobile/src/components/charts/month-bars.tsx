import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { largest, PairedBars, ratio } from './paired-bars';

export interface MonthBar {
  key: string;
  /** "nov. 2026". */
  label: string;
  value: string;
  /** The amount(s) in text, shown under the bar. */
  text: string;
  /** Set to compare: drawn as an outline. */
  planned?: string;
  accessibilityLabel: string;
  onPress: () => void;
}

/** One horizontal bar per month, oldest first, each with its values in text. */
export function MonthBars({ rows }: { rows: readonly MonthBar[] }) {
  const theme = useTheme();
  const max = largest(rows.flatMap((r) => [r.value, r.planned ?? '0']));
  return (
    <View>
      {rows.map((r) => (
        <Pressable
          key={r.key}
          accessibilityRole="button"
          accessibilityLabel={r.accessibilityLabel}
          onPress={r.onPress}
          style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
          <View style={styles.between}>
            <ThemedText type="small">{r.label}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.numbers}>
              {r.text}
            </ThemedText>
          </View>
          {r.planned !== undefined ? (
            <PairedBars planned={ratio(r.planned, max)} actual={ratio(r.value, max)} />
          ) : (
            <View style={[styles.bar, { width: `${Math.round(ratio(r.value, max) * 100)}%`, backgroundColor: theme.primary }]} />
          )}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: MinTouchTarget, gap: Spacing.one, paddingVertical: Spacing.one, justifyContent: 'center' },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Spacing.two },
  numbers: { fontVariant: ['tabular-nums'] },
  bar: { height: 9, borderRadius: 5 },
});
