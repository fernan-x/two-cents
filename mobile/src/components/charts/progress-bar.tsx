import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ProgressBar, type Tone } from '@/components/ui';
import { MinTouchTarget, Spacing } from '@/constants/theme';

/**
 * A labelled progress bar that reads as one element: its title, percentage, values and state. The
 * bar itself is decoration; everything it shows is also written.
 */
export function LabelledProgress({
  title,
  permille,
  percent,
  detail,
  end,
  state,
  tone,
  badge,
  onPress,
}: {
  title: string;
  permille: number;
  /** "84 %", already formatted. */
  percent: string;
  /** "336,00 € dépensés sur 400,00 €". */
  detail: string;
  /** "Reste 64,00 €", at the end of the line. */
  end?: string;
  /** The warning in words, also shown by `badge`. */
  state?: string;
  tone: Tone;
  badge?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? 'button' : 'progressbar'}
      accessibilityLabel={[title, percent, detail, state ?? end].filter(Boolean).join(', ')}
      accessibilityValue={{ min: 0, max: 100, now: Math.min(100, Math.max(0, Math.round(permille / 10))) }}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.block, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.between}>
        <ThemedText type="smallBold" style={styles.shrink}>
          {title}
        </ThemedText>
        {badge ? <View style={styles.shrink}>{badge}</View> : end ? <ThemedText type="small">{end}</ThemedText> : null}
      </View>
      <ProgressBar value={permille / 1000} tone={tone} height={8} />
      <ThemedText type="small" themeColor="textSecondary">
        {detail}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  block: { minHeight: MinTouchTarget, gap: Spacing.one, justifyContent: 'center' },
  shrink: { flexShrink: 1 },
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.two },
});
