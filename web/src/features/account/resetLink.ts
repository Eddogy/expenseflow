// The one-time password link. The token sits after "#": browsers never send that part to a server,
// so it cannot end up in access logs or in the Referer header.

export interface ResetLink {
  userId: string;
  token: string;
}

const build = (address: string, link: ResetLink) => `${address}#${new URLSearchParams({ user: link.userId, token: link.token }).toString()}`;

export const buildResetUrl = (origin: string, link: ResetLink): string => build(`${origin}/reset-password`, link);

/** The same kind of link for a new person, with kinder words on the page. */
export const buildWelcomeUrl = (origin: string, link: ResetLink): string => build(`${origin}/welcome`, link);

export function readResetLink(hash: string): ResetLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const userId = params.get('user') ?? '';
  const token = params.get('token') ?? '';
  return userId === '' || token === '' ? null : { userId, token };
}
