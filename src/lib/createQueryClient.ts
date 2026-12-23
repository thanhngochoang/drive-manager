import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { handleAuthExpiry } from './authExpiry';

/** Rust đã tự thử lại khi gọi Google, nên giao diện không thử lại thêm. */
export function createQueryClient(): QueryClient {
  const onError = (error: unknown) => { handleAuthExpiry(client, error); };
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        retry: false, staleTime: Infinity, gcTime: Infinity,
        refetchOnWindowFocus: false, refetchOnReconnect: false, networkMode: 'always',
      },
      mutations: { networkMode: 'always' },
    },
  });
  return client;
}
