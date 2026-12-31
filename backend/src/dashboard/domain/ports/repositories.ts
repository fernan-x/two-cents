export interface TransferMarkRecord {
  monthId: string;
  membershipId: string;
  /** The planned transfer when it was ticked (FR-013). */
  amountMinor: bigint;
  markedAt: Date;
}

/** "Transfer done" per member and month (FR-012); no record = not done. */
export interface TransferMarkRepository {
  listForMonth(monthId: string): Promise<TransferMarkRecord[]>;
  save(mark: TransferMarkRecord): Promise<void>;
  delete(monthId: string, membershipId: string): Promise<void>;
}
export const TRANSFER_MARK_REPOSITORY = Symbol('TransferMarkRepository');

export interface RecapPreferenceRepository {
  /** False when never set (FR-029). */
  isEnabled(membershipId: string): Promise<boolean>;
  set(membershipId: string, enabled: boolean, now: Date): Promise<void>;
  /** User ids of the current members who asked for the recap. */
  recipients(budgetId: string): Promise<string[]>;
}
export const RECAP_PREFERENCE_REPOSITORY = Symbol('RecapPreferenceRepository');

/** What a month's dashboard depends on, besides its members and the date (research R4). */
export interface MonthState {
  revision: string | null;
  /** The month just before: its transactions tell when payments are expected. */
  previousRevision: string | null;
  rulesCount: number;
  rulesLatest: string | null;
  /** The latest earlier month that has lines (FR-034). */
  copyFrom: string | null;
}

export interface DashboardStateReader {
  /** One light query, for the 304 path. */
  month(budgetId: string, periodStart: string): Promise<MonthState>;
}
export const DASHBOARD_STATE_READER = Symbol('DashboardStateReader');
