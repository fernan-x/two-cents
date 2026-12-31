import type { Figure as FigureId } from '@two-cents/shared/domain';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { spokenAmount } from '@/components/amount';
import { ThemedText } from '@/components/themed-text';
import { FontFamily, MinTouchTarget, Spacing } from '@/constants/theme';
import { useLargeText } from '@/hooks/use-large-text';

import { useDash } from './context';

/**
 * An amount that opens what it is made of (FR-011). `label` is what is shown beside it; `name` adds
 * whose it is for screen readers, where the surrounding card is not visible.
 */
export function Figure({
  figure,
  label,
  spokenLabel,
  name,
  minor,
  layout = 'row',
  big = false,
}: {
  figure: FigureId;
  label: string;
  /** Replaces `label` for screen readers when it only makes sense in its row. */
  spokenLabel?: string;
  name?: string;
  minor: string;
  layout?: 'row' | 'tile';
  big?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { d, money, openFigure } = useDash();
  const large = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('dashboard.figures.a11y', {
        label: name ? `${label}, ${name}` : (spokenLabel ?? label),
        amount: spokenAmount(t, minor, d.currency, i18n.language),
      })}
      onPress={() => openFigure(figure)}
      style={({ pressed }) => [layout === 'row' ? styles.row : styles.tile, layout === 'tile' && large ? styles.full : null, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={layout === 'row' ? styles.flex : undefined}>
        <ThemedText type="small" themeColor="textSecondary">
          {label}
        </ThemedText>
      </View>
      {/* Never split over two lines: half an amount reads as another amount. */}
      <ThemedText numberOfLines={1} adjustsFontSizeToFit style={big ? styles.big : styles.amount}>
        {money(minor)}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flexShrink: 1 },
  row: {
    minHeight: MinTouchTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: Spacing.two,
  },
  // Two tiles per line, one when the text is large.
  tile: { minHeight: MinTouchTarget, minWidth: 130, flexGrow: 1, flexBasis: '45%', justifyContent: 'center' },
  full: { flexBasis: '100%' },
  amount: { fontSize: 17, lineHeight: 24, fontFamily: FontFamily.semibold, fontVariant: ['tabular-nums'] },
  big: { fontSize: 26, lineHeight: 34, fontFamily: FontFamily.bold, fontVariant: ['tabular-nums'] },
});
