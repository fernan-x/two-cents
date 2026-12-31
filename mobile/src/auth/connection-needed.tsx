import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Button } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Signed in, but nothing is saved on this device and the server cannot be reached (spec 005 R5). */
export function ConnectionNeeded({ onRetry }: { onRetry: () => Promise<void> }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [loading, setLoading] = useState(false);
  const retry = () => {
    setLoading(true);
    void onRetry().finally(() => setLoading(false));
  };
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <Icon name="alert" size={32} />
      <ThemedText accessibilityRole="header" type="smallBold" style={styles.center}>
        {t('auth.connectionNeeded.title')}
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.center}>
        {t('auth.connectionNeeded.body')}
      </ThemedText>
      <Button label={t('common.retry')} loading={loading} onPress={retry} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.three, padding: Spacing.four },
  center: { textAlign: 'center' },
});
