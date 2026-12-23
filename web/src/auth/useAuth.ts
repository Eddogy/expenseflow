import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { t } from '../i18n/index.ts';
import { api, ensureOk } from '../api/client.ts';
import { ApiError } from '../api/errors.ts';
import type { components } from '../api/schema';
import type { Role } from '../api/types.ts';

// Who is signed in: the cookie is HttpOnly and JavaScript cannot see it, so we ask the server (GET /auth/me).

type Me = components['schemas']['MeDto'];

export const ME_KEY = ['me'] as const;

/** The user with one main role: the menu and the home page are made for one role. */
export interface SessionUser extends Me {
  role: Role;
}

// With several roles the highest one counts, because it sees the widest menu
const ROLE_PRIORITY: readonly Role[] = ['Administrator', 'Accountant', 'Manager', 'Employee'];

export function primaryRole(roles: readonly string[]): Role | undefined {
  return ROLE_PRIORITY.find((r) => roles.includes(r));
}

/** GET /auth/me. A 401 means "not signed in" (null), it is not an error. */
export async function fetchMe(): Promise<SessionUser | null> {
  const { data, response } = await api.GET('/api/v1/auth/me');
  if (response.status === 401) return null;
  if (!response.ok || data === undefined) throw new ApiError(response.status, t('Could not check the sign-in (the server answered with code {{status}}).', { status: response.status }));
  return { ...data, role: primaryRole(data.roles) ?? 'Employee' };
}

export function useAuth() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 60_000 });

  // After signing out the cache is cleared, so that the next person at the same computer does not see the previous user's data.
  const logout = useMutation({
    mutationFn: () => ensureOk(api.POST('/api/v1/auth/logout')),
    onSettled: () => {
      // Not client.clear(): it would also detach the ['me'] query, and the page would not update without Ctrl+R.
      client.setQueryData(ME_KEY, null);
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
      // Guard remembers the page of the previous user. We go to /login without it, so that the next person does not get "Access denied".
      setTimeout(() => void navigate('/login', { replace: true }), 0);
    },
  });

  return {
    user: query.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    retry: () => void query.refetch(),
    logout: () => logout.mutate(),
  };
}

/** The role of the signed-in user; use it only on pages protected by Guard. */
export function useRole(): Role {
  return useAuth().user?.role ?? 'Employee';
}

/** Every right the person has. A manager can also be an accountant, so menus and page guards look at all of them. */
export function useRoles(): readonly Role[] {
  const roles = useAuth().user?.roles ?? [];
  const special = ROLE_PRIORITY.filter((r) => r !== 'Employee' && roles.includes(r));
  return special.length > 0 ? special : ['Employee'];
}

/** The number of the signed-in employee ("my" expenses are found by it). */
export function usePersonId(): number {
  return useAuth().user?.employeeId ?? 0;
}

/** Can the user submit expenses? Any role will do, an account without a role cannot. */
export function useCanSubmit(): boolean {
  const roles = useAuth().user?.roles ?? [];
  return ['Employee', 'Manager', 'Accountant', 'Administrator'].some((r) => roles.includes(r));
}
