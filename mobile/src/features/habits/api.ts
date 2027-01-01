import { type CompleteReviewRequest, HabitPreferences, HabitsView, Mascot } from '@two-cents/shared/contracts';

import { apiRequest } from '@/auth/api-client';

const b = (id: string) => `/v1/budgets/${encodeURIComponent(id)}`;

/** Typed calls for spec 006 (contracts/rest-api.md); every response is parsed with its contract. */
export const habitsApi = {
  view: (id: string) => apiRequest('GET', `${b(id)}/habits`, { schema: HabitsView }),
  /** "Nothing spent" on a day; sending it twice changes nothing. */
  confirmDay: (id: string, day: string) => apiRequest('PUT', `${b(id)}/check-ins/${day}`, { schema: HabitsView }),
  setPreferences: (id: string, body: HabitPreferences) =>
    apiRequest('PUT', `${b(id)}/habit-preferences`, { body, schema: HabitPreferences }),
  setMascot: (id: string, body: Mascot) => apiRequest('PUT', `${b(id)}/mascot`, { body, schema: Mascot }),
  /** Only for me; sending it twice changes nothing. */
  markSeen: (id: string, keys: string[]) => apiRequest('POST', `${b(id)}/celebrations/seen`, { body: { keys } }),
  completeReview: (id: string, monthStart: string, body: CompleteReviewRequest) =>
    apiRequest('POST', `${b(id)}/months/${encodeURIComponent(monthStart)}/review`, { body, schema: HabitsView }),
};
