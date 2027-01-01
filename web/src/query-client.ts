import { QueryClient } from '@tanstack/react-query';

import { ApiError } from '@/auth/api-client';
import { SAVED_QUERY_MAX_AGE } from '@/storage/saved-queries';


/** Once more after a network or server failure; asking again never changes a refusal. */
const retry = (count: number, error: Error) => count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry, staleTime: 30_000, gcTime: SAVED_QUERY_MAX_AGE } },
  });

/** The app's figures in memory. Emptied as soon as the session ends. */
export const queryClient = createQueryClient();
