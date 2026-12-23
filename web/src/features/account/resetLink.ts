// The one-time password link. The token sits after "#": browsers never send that part to a server,
// so it cannot end up in access logs or in the Referer header.

export interface ResetLink {
  userId: string;
  token: string;
}

export function buildResetUrl(origin: string, link: ResetLink): string {
  return `${origin}/reset-password#${new URLSearchParams({ user: link.userId, token: link.token }).toString()}`;
}

export function readResetLink(hash: string): ResetLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const userId = params.get('user') ?? '';
  const token = params.get('token') ?? '';
  return userId === '' || token === '' ? null : { userId, token };
}
