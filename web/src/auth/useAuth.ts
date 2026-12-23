import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api, ensureOk } from '../api/client.ts';
import { ApiError } from '../api/errors.ts';
import type { components } from '../api/schema';
import type { Role } from '../api/types.ts';

// Kas prisijungęs: slapukas HttpOnly, JavaScript jo nemato, todėl klausiame serverio (GET /auth/me).

type Me = components['schemas']['MeDto'];

export const ME_KEY = ['me'] as const;

/** Naudotojas su vienu pagrindiniu vaidmeniu – meniu ir pradžia skirti vienam vaidmeniui. */
export interface SessionUser extends Me {
  role: Role;
}

// Kai vaidmenų keli, imamas aukščiausias – tada matomas platesnis meniu
const ROLE_PRIORITY: readonly Role[] = ['Administratorius', 'Buhalteris', 'Vadovas', 'Darbuotojas'];

export function primaryRole(roles: readonly string[]): Role | undefined {
  return ROLE_PRIORITY.find((r) => roles.includes(r));
}

/** GET /auth/me. 401 reiškia „neprisijungęs“ (null), o ne klaidą. */
export async function fetchMe(): Promise<SessionUser | null> {
  const { data, response } = await api.GET('/api/v1/auth/me');
  if (response.status === 401) return null;
  if (!response.ok || data === undefined) throw new ApiError(response.status, `Nepavyko patikrinti prisijungimo (serveris atsakė kodu ${response.status}).`);
  return { ...data, role: primaryRole(data.roles) ?? 'Darbuotojas' };
}

export function useAuth() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ME_KEY, queryFn: fetchMe, staleTime: 60_000 });

  // Atsijungus išvalome talpyklą, kad kitas žmogus tame pačiame kompiuteryje nepamatytų ankstesnio naudotojo duomenų.
  const logout = useMutation({
    mutationFn: () => ensureOk(api.POST('/api/v1/auth/logout')),
    onSettled: () => {
      // Ne client.clear(): jis atjungtų ir ['me'] užklausą, ir puslapis neatsinaujintų be Ctrl+R.
      client.setQueryData(ME_KEY, null);
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== ME_KEY[0] });
      // Guard įsimena ankstesnio naudotojo puslapį; einame į /login be jo, kad kitas žmogus negautų „Prieiga draudžiama“.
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

/** Prisijungusio naudotojo vaidmuo; naudoti tik Guard saugomuose puslapiuose. */
export function useRole(): Role {
  return useAuth().user?.role ?? 'Darbuotojas';
}

/** Every right the person has. A manager can also be an accountant, so menus and page guards look at all of them. */
export function useRoles(): readonly Role[] {
  const roles = useAuth().user?.roles ?? [];
  const special = ROLE_PRIORITY.filter((r) => r !== 'Darbuotojas' && roles.includes(r));
  return special.length > 0 ? special : ['Darbuotojas'];
}

/** Prisijungusio darbuotojo numeris (pagal jį rodomos „mano“ išlaidos). */
export function usePersonId(): number {
  return useAuth().user?.employeeId ?? 0;
}

/** Ar gali teikti išlaidas: tinka bet kuris vaidmuo, paskyra be vaidmens – ne. */
export function useCanSubmit(): boolean {
  const roles = useAuth().user?.roles ?? [];
  return ['Darbuotojas', 'Vadovas', 'Buhalteris', 'Administratorius'].some((r) => roles.includes(r));
}
