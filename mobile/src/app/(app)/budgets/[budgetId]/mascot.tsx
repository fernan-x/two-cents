import { useMutation, useQueryClient } from '@tanstack/react-query';
import { COLLARS, type HabitsView, type Mascot } from '@two-cents/shared/contracts';
import { fluffLevel } from '@two-cents/shared/domain';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/auth/error-message';
import { Button, ErrorBanner, FormScreen, TextField } from '@/components/form';
import { ThemedText } from '@/components/themed-text';
import { CollarColors, MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useCan } from '@/features/budgets/use-can';
import { habitsApi } from '@/features/habits/api';
import { habitsKeys } from '@/features/habits/query-keys';
import { useHabits } from '@/features/habits/use-habits';
import { appIcon } from '@/features/mascot/app-icon';
import { Dog } from '@/features/mascot/dog';
import { useDogName } from '@/features/mascot/use-mascot';
import { useIsOnline } from '@/features/planning/online';
import { useTheme } from '@/hooks/use-theme';

/** The household's dog: its name and collar for everyone, the app icon for this phone (FR-018, FR-023). */
export default function MascotScreen() {
  const { t } = useTranslation();
  const { budgetId } = useLocalSearchParams<{ budgetId: string }>();
  const { data, error } = useHabits(budgetId);
  if (data) return <MascotForm budgetId={budgetId} view={data} />;
  return (
    <FormScreen>
      {error ? <ErrorBanner message={errorMessage(t, error)} /> : <ActivityIndicator accessibilityLabel={t('common.loading')} />}
    </FormScreen>
  );
}

function MascotForm({ budgetId, view }: { budgetId: string; view: HabitsView }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const online = useIsOnline();
  const canWrite = useCan(budgetId, 'entries.write');
  const [name, setName] = useState(view.mascot.name ?? '');
  const [collar, setCollar] = useState(view.mascot.collar);
  const shownName = useDogName(view.mascot.name);
  const save = useMutation({
    mutationFn: (mascot: Mascot) => habitsApi.setMascot(budgetId, mascot),
    onSuccess: (mascot) => {
      client.setQueryData<HabitsView>(habitsKeys.view(budgetId), (v) => (v ? { ...v, mascot } : v));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    },
  });

  return (
    <FormScreen>
      <View style={styles.center}>
        <Dog mood="smile" fluff={fluffLevel(view.streak.current)} collar={collar} size={200} play={0} />
      </View>
      {canWrite ? (
        <>
          <TextField label={t('mascot.edit.name')} hint={t('mascot.edit.nameHint')} value={name} onChangeText={setName} maxLength={20} autoCorrect={false} />
          <View accessibilityRole="radiogroup" accessibilityLabel={t('mascot.edit.collar')} style={styles.block}>
            <ThemedText type="smallBold">{t('mascot.edit.collar')}</ThemedText>
            <View style={styles.collars}>
              {COLLARS.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: c === collar }}
                  onPress={() => setCollar(c)}
                  style={[styles.collar, { borderColor: c === collar ? theme.primary : theme.border }]}>
                  <View style={[styles.swatch, { backgroundColor: CollarColors[c] }]} />
                  <ThemedText type={c === collar ? 'smallBold' : 'small'}>{t(`mascot.edit.collars.${c}`)}</ThemedText>
                </Pressable>
              ))}
            </View>
          </View>
          <ErrorBanner message={save.error ? errorMessage(t, save.error) : null} />
          <Button label={t('mascot.edit.save')} disabled={!online} loading={save.isPending} onPress={() => save.mutate({ name: name.trim() || null, collar })} />
        </>
      ) : (
        <ThemedText style={styles.name}>{shownName}</ThemedText>
      )}
      <AppIconRow />
    </FormScreen>
  );
}

function AppIconRow() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [icon] = useState(appIcon);
  const [on, setOn] = useState(() => icon?.isDog() ?? false);
  const [failed, setFailed] = useState(false);
  if (!icon) return null;
  const change = (next: boolean) => {
    setFailed(false);
    icon.setDog(next).then(
      () => setOn(next),
      () => setFailed(true),
    );
  };
  return (
    <>
      <View style={styles.row}>
        <View style={styles.flex}>
          <ThemedText>{t('mascot.edit.icon')}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('mascot.edit.iconHint')}
          </ThemedText>
        </View>
        <Switch accessibilityLabel={t('mascot.edit.icon')} value={on} onValueChange={change} trackColor={{ true: theme.primary, false: theme.track }} />
      </View>
      <ErrorBanner message={failed ? t('mascot.edit.iconFailed') : null} />
    </>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  block: { gap: Spacing.two },
  flex: { flex: 1 },
  name: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, minHeight: MinTouchTarget },
  collars: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  collar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three,
    borderWidth: 2,
    borderRadius: Radius.full,
  },
  swatch: { width: 20, height: 20, borderRadius: 10 },
});
