export type SupabaseCredentials = { url: string; key: string; anon: string; admin: string; legacy: boolean };
export function isUserToken(token: unknown): token is string;
export function resolveCredentials(env: Record<string, string | undefined>): SupabaseCredentials;
export function backendRequest(config: SupabaseCredentials, path: string, options?: RequestInit, accessToken?: string, auth?: boolean): { url: string; options: RequestInit };
