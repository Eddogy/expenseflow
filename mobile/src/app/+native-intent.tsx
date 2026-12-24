// Links that open the app. The router would look for a screen with such a name,
// but the answer of the company account is taken by the screen that asked for it (auth/companyAccount.ts).
export function redirectSystemPath({ path }: { path: string }): string | null {
  return path.includes('sign-in') ? null : path;
}
