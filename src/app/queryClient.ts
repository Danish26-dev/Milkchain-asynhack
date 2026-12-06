import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../services/api/types'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      // 'always': run queries while offline. Local IndexedDB reads must keep working, and API
      // calls should fail fast into the explicit offline UI instead of pausing in a loading state.
      networkMode: 'always',
      // retry transient failures only; a 404 or a contract mismatch will not fix itself
      // (5xx too: the backend answers 502 ens_unavailable when Sepolia is briefly unreachable)
      retry: (count, err) => count < 2 && err instanceof ApiError && (['network', 'timeout'].includes(err.kind) || (err.status ?? 0) >= 500),
    },
  },
})
