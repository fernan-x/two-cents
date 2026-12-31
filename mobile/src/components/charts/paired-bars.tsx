import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Share of the widest bar, 0 to 1. Ratios only: no amount goes through a float for display. */
export const ratio = (value: string, max: bigint): number => {
  const v = BigInt(value);
  return max <= 0n || v <= 0n ? 0 : Number((v * 1000n) / max) / 1000;
};

export const largest = (values: readonly string[]): bigint => values.reduce((m, v) => (BigInt(v) > m ? BigInt(v) : m), 0n);

/**
 * Planned as an outline above actual as a solid bar, so the two differ in shape and not in color
 * only. Hidden from screen readers: the amounts beside it are the text alternative.
 */
export function PairedBars({ planned, actual, over = false }: { planned: number; actual: number; over?: boolean }) {
  const theme = useTheme();
  const width = (v: number) => `${Math.round(v * 100)}%` as const;
  return (
    <View style={styles.bars} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={[styles.outline, { width: width(planned), borderColor: theme.textSecondary, borderWidth: planned > 0 ? 1.5 : 0 }]} />
      <View style={[styles.solid, { width: width(actual), backgroundColor: over ? theme.danger : theme.primary }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { gap: Spacing.half },
  outline: { height: 9, borderRadius: 5 },
  solid: { height: 9, borderRadius: 5 },
});
