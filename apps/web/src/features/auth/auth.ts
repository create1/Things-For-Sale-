import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, setCsrfToken, type AuthState } from '../../lib/api';

export const authQuery = queryOptions({
  queryKey: ['auth'],
  queryFn: async () => {
    const s = await api.get<AuthState>('/api/auth/state');
    setCsrfToken(s.csrfToken);
    return s;
  },
  staleTime: 60_000,
});

export function useSetup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { email: string; password: string }) =>
      api.post<{ ok: true }>('/api/auth/setup', b),
    // Awaited before the caller's onSuccess, so route guards see the new session.
    onSuccess: () => qc.fetchQuery({ ...authQuery, staleTime: 0 }),
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (b: { email: string; password: string; totp?: string }) =>
      api.post<{ ok?: true; totpRequired?: true }>('/api/auth/login', b),
    onSuccess: (r) => (r.ok ? qc.fetchQuery({ ...authQuery, staleTime: 0 }) : undefined),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<void>('/api/auth/logout'),
    onSettled: () => {
      setCsrfToken(null);
      qc.clear();
    },
  });
}
