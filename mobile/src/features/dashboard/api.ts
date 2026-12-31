import { DashboardResponse, RecapPreference, TransferMarkResponse, TrendsView } from '@two-cents/shared/contracts';

import { apiConditionalGet, apiRequest } from '@/auth/api-client';

const b = (id: string) => `/v1/budgets/${encodeURIComponent(id)}`;
const m = (id: string, start: string) => `${b(id)}/months/${encodeURIComponent(start)}`;

/** Typed calls for spec 005 (contracts/rest-api.md); every response is parsed with its contract. */
export const dashboardApi = {
  month: (id: string, start: string, etag: string | null) =>
    apiConditionalGet(`${m(id, start)}/dashboard`, DashboardResponse, etag),
  trends: (id: string, start: string, etag: string | null) =>
    apiConditionalGet(`${m(id, start)}/dashboard/trends`, TrendsView, etag),
  markTransfer: (id: string, start: string, amountMinor: string) =>
    apiRequest('PUT', `${m(id, start)}/transfers/me`, { body: { amountMinor }, schema: TransferMarkResponse }),
  unmarkTransfer: (id: string, start: string) => apiRequest('DELETE', `${m(id, start)}/transfers/me`),
  recap: (id: string) => apiRequest('GET', `${b(id)}/recap-preference`, { schema: RecapPreference }),
  setRecap: (id: string, enabled: boolean) =>
    apiRequest('PUT', `${b(id)}/recap-preference`, { body: { enabled }, schema: RecapPreference }),
};
