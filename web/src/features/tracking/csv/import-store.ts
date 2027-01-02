import type { ReviewRow } from './import-model';

/** The statement being imported, between its two pages. In memory only: a reload starts again. */
export const csvImportStore: { budgetId: string | null; account: 'joint' | 'member'; review: ReviewRow[] } = { budgetId: null, account: 'joint', review: [] };
