import { onlineManager } from '@tanstack/react-query';
import type { MonthDetail } from '@two-cents/shared/contracts';
import { useSyncExternalStore } from 'react';

/** TanStack Query assumes "online" until the first event: an app opened offline must know at once. */
export function setupOnlineManager(): void {
  onlineManager.setOnline(navigator.onLine);
}

/** Whether the browser is online, as TanStack Query sees it. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(
    (onChange) => onlineManager.subscribe(onChange),
    () => onlineManager.isOnline(),
  );
}

/**
 * Offline, a month is shown read-only (spec 003 edge case "Offline"): every edit control reads these
 * flags, so turning them off disables editing everywhere without touching each screen.
 */
export function readOnlyWhenOffline(detail: MonthDetail, online: boolean): MonthDetail {
  if (online) return detail;
  return {
    ...detail,
    can: { editShared: false, changeStatus: [] },
    lines: detail.lines.map((l) => (l.editable ? { ...l, editable: false } : l)),
    incomes: detail.incomes.map((i) => (i.editable ? { ...i, editable: false } : i)),
  };
}
