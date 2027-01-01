import type { GoalView } from '@two-cents/shared/contracts';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Path, Rect } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { formatMinor } from '@/features/budgets/format';
import { formatPermille } from '@/features/tracking/tracking-cards';
import { useTheme } from '@/hooks/use-theme';

import { goalMonth } from './target-month';

const JAR = 'M14 16 Q6 20 6 30 V66 Q6 76 16 76 H48 Q58 76 58 66 V30 Q58 20 50 16 Z';
const TOP = 16;
const BOTTOM = 76;

/** A jar filled to `permille`. Decorative: the figures are always written beside it. */
export function Jar({ permille }: { permille: number }) {
  const theme = useTheme();
  const full = permille >= 1000;
  const height = ((BOTTOM - TOP) * Math.min(permille, 1000)) / 1000;
  return (
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={56} height={70} viewBox="0 0 64 80">
        <Defs>
          <ClipPath id="jar">
            <Path d={JAR} />
          </ClipPath>
        </Defs>
        <Path d={JAR} fill={theme.track} />
        <Rect testID="jar-fill" x={0} y={BOTTOM - height} width={64} height={height} fill={full ? theme.success : theme.primaryLight} clipPath="url(#jar)" />
        <Path d={JAR} fill="none" stroke={theme.textSecondary} strokeWidth={2.5} />
        <Rect x={12} y={6} width={40} height={9} rx={3} fill={theme.textSecondary} />
      </Svg>
    </View>
  );
}

/** One goal: its jar and the household's total, never anyone's part (FR-001). */
export function GoalRow({ goal, currency, onPress }: { goal: GoalView; currency: string; onPress?: () => void }) {
  const { t, i18n } = useTranslation();
  const money = (minor: string) => formatMinor(minor, currency, i18n.language);
  const figures = t('goals.savedOf', { saved: money(goal.savedMinor), target: money(goal.targetMinor) });
  const percent = formatPermille(goal.permille, i18n.language);
  const by = goal.targetDate ? t('goals.by', { month: goalMonth(goal.targetDate, i18n.language) }) : null;
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessible
      accessibilityLabel={[goal.name, percent, figures, by].filter(Boolean).join(', ')}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}>
      <Jar permille={goal.permille} />
      <View style={styles.flex}>
        <ThemedText type="smallBold">{goal.name}</ThemedText>
        <ThemedText type="small">{figures}</ThemedText>
        {by ? (
          <ThemedText type="small" themeColor="textSecondary">
            {by}
          </ThemedText>
        ) : null}
      </View>
      <ThemedText type="smallBold">{percent}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
});
