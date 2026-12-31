import { type CreateGoalRequest, GoalHistoryResponse, GoalsView, type UpdateGoalRequest } from '@two-cents/shared/contracts';

import { apiRequest } from '@/auth/api-client';

const g = (budgetId: string, rest = '') => `/v1/budgets/${encodeURIComponent(budgetId)}/goals${rest}`;

/** Savings goals (contracts/rest-api.md); every write answers all the goals. */
export const goalsApi = {
  list: (id: string) => apiRequest('GET', g(id), { schema: GoalsView }),
  history: (id: string) => apiRequest('GET', g(id, '/history'), { schema: GoalHistoryResponse }),
  create: (id: string, body: CreateGoalRequest) => apiRequest('POST', g(id), { body, schema: GoalsView }),
  update: (id: string, goalId: string, body: UpdateGoalRequest) => apiRequest('PATCH', g(id, `/${goalId}`), { body, schema: GoalsView }),
  remove: (id: string, goalId: string, version: number) =>
    apiRequest('DELETE', g(id, `/${goalId}?expectedVersion=${version}`), { schema: GoalsView }),
};
