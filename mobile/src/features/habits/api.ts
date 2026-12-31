import { type CompleteReviewRequest, HabitPreferences, HabitsView } from '@two-cents/shared/contracts';

import { apiRequest } from '@/auth/api-client';

const b = (id: string) => `/v1/budgets/${encodeURIComponent(id)}`;

/** Typed calls for spec 006 (contracts/rest-api.md); every response is parsed with its contract. */
export const habitsApi = {
  view: (id: string) => apiRequest('GET', `${b(id)}/habits`, { schema: HabitsView }),
  /** "Nothing spent" on a day; sending it twice changes nothing. */
  confirmDay: (id: string, day: string) => apiRequest('PUT', `${b(id)}/check-ins/${day}`, { schema: HabitsView }),
  setPreferences: (id: string, body: HabitPreferences) =>
    apiRequest('PUT', `${b(id)}/habit-preferences`, { body, schema: HabitPreferences }),
  completeReview: (id: string, monthStart: string, body: CompleteReviewRequest) =>
    apiRequest('POST', `${b(id)}/months/${encodeURIComponent(monthStart)}/review`, { body, schema: HabitsView }),
};
