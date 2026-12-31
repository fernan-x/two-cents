import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Celebration, HabitsView } from '@two-cents/shared/contracts';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { habitsApi } from '@/features/habits/api';
import { habitsKeys } from '@/features/habits/query-keys';
import { useAppActive } from '@/features/planning/use-month';

/** FR-005: 3 seconds at most. */
export const CELEBRATION_MS = 3_000;

/**
 * What to celebrate now, all at once, and how to end it. It ends by itself while the screen is in
 * front, and is then marked as seen so it shows once on any device (FR-021).
 */
export function useCelebration(budgetId: string, celebrations: readonly Celebration[]) {
  const client = useQueryClient();
  const active = useAppActive();
  const showing = useIsFocused() && active;
  // Kept here too: an answer already on its way may still list what was just seen.
  const [ended, setEnded] = useState<readonly string[]>([]);
  const { mutate } = useMutation({ mutationFn: (keys: string[]) => habitsApi.markSeen(budgetId, keys), retry: 3 });

  const current = useMemo(() => celebrations.filter((c) => !ended.includes(c.key)), [celebrations, ended]);
  const keys = current.map((c) => c.key).join(' ');
  const end = useCallback(() => {
    if (!keys) return;
    const seen = keys.split(' ');
    setEnded((before) => [...before, ...seen]);
    client.setQueryData<HabitsView>(habitsKeys.view(budgetId), (view) =>
      view ? { ...view, celebrations: view.celebrations.filter((c) => !seen.includes(c.key)) } : view,
    );
    mutate(seen);
  }, [keys, client, budgetId, mutate]);

  useEffect(() => {
    if (!keys || !showing) return;
    const timer = setTimeout(end, CELEBRATION_MS);
    return () => clearTimeout(timer);
  }, [keys, showing, end]);
  return { current, end };
}
