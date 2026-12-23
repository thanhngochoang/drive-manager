import type { QueryClient } from '@tanstack/react-query';
import type { Session } from '@/types/drive';
import { toAppError } from './errors';
import { queryKeys } from './queryKeys';

/** Đưa giao diện về màn hình đăng nhập và bỏ dữ liệu của tài khoản cũ. */
export function clearSession(client: QueryClient, notice: 'expired' | null): void {
  client.setQueryData(queryKeys.authNotice, notice);
  client.setQueryData<Session>(queryKeys.session, (session) => session && { ...session, account: null });
  client.removeQueries({ queryKey: queryKeys.drive });
}

export function handleAuthExpiry(client: QueryClient, error: unknown): void {
  if (toAppError(error).code === 'AuthExpired') clearSession(client, 'expired');
}
