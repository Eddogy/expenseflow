import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { api, ensureOk } from '../api/client.ts';
import { errorMessage } from '../api/errors.ts';
import { fetchMe, ME_KEY } from '../auth/useAuth.ts';
import { showToast } from '../lib/toast.ts';
import { password } from './server.ts';

/** Signs in as somebody else, the ordinary way: the same request the sign-in form sends. */
export function useBecome() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { pathname, state } = useLocation();

  return useMutation({
    mutationFn: async (email: string) => {
      await ensureOk(api.POST('/api/v1/auth/login', { body: { email, password: await password } }));
      return fetchMe();
    },
    onSuccess: (me) => {
      // An expense stays open: the manager sees the same page with other buttons. Other pages may not be for this person.
      const wanted = (state as { from?: unknown } | null)?.from;
      const target = /^\/expenses\/\d+$/.test(pathname) ? pathname : typeof wanted === 'string' ? wanted : '/';
      void navigate(target, { replace: pathname === '/login' });
      client.setQueryData(ME_KEY, me);
      void client.resetQueries({ predicate: (query) => query.queryKey[0] !== ME_KEY[0] }); // nothing of the previous person stays
    },
    onError: (error) => showToast(errorMessage(error), 'danger'),
  });
}
