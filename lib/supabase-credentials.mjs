const jwtPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function isUserToken(token) {
  return typeof token === "string" && jwtPattern.test(token);
}

function legacyRole(key, role, ref) {
  if (!isUserToken(key)) return false;
  try {
    const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
    // Configuration check only; Supabase verifies the signature on every request.
    return claims?.role === role && claims?.ref === ref;
  } catch { return false; }
}

export function resolveCredentials(env) {
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, "");
  const admin = env.WORKBRIDGE_ADMIN_USER_ID?.trim();
  const ref = url?.match(/^https:\/\/([a-z0-9-]+)\.supabase\.co$/i)?.[1]?.toLowerCase();
  if (!ref || !admin || !uuidPattern.test(admin)) throw new Error("Service unavailable");
  if (env.SUPABASE_PUBLISHABLE_KEY !== undefined || env.SUPABASE_SECRET_KEY !== undefined) {
    const anon = env.SUPABASE_PUBLISHABLE_KEY?.trim();
    const key = env.SUPABASE_SECRET_KEY?.trim();
    if (!anon || !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(anon) || !/^sb_secret_[A-Za-z0-9_-]+$/.test(key)) throw new Error("Service unavailable");
    return { url: url.toLowerCase(), key, anon, admin: admin.toLowerCase(), legacy: false };
  }
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const anon = env.SUPABASE_ANON_KEY?.trim();
  if (!legacyRole(key, "service_role", ref) || !legacyRole(anon, "anon", ref)) throw new Error("Service unavailable");
  return { url: url.toLowerCase(), key, anon, admin: admin.toLowerCase(), legacy: true };
}

export function backendRequest(config, path, options = {}, accessToken, auth = false) {
  const prefix = auth ? "/auth/v1/" : "/rest/v1/";
  if (!path.startsWith(prefix) || path.includes("\\") || (accessToken !== undefined && (!auth || !isUserToken(accessToken)))) throw new Error("Invalid backend request");
  const url = new URL(path, config.url);
  if (url.origin !== config.url || !url.pathname.startsWith(prefix) || url.hash) throw new Error("Invalid backend request");
  const headers = new Headers();
  const supplied = new Headers(options.headers);
  if (supplied.has("Prefer")) headers.set("Prefer", supplied.get("Prefer"));
  const apiKey = auth ? config.anon : config.key;
  headers.set("apikey", apiKey);
  headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", "Bearer " + accessToken);
  else if (config.legacy) headers.set("Authorization", "Bearer " + apiKey);
  return { url: url.href, options: { ...options, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15000), headers } };
}
