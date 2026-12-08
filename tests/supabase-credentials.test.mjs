import test from "node:test";
import assert from "node:assert/strict";
import { resolveCredentials, backendRequest, isUserToken } from "../lib/supabase-credentials.mjs";
const base = { SUPABASE_URL: "https://example.supabase.co", WORKBRIDGE_ADMIN_USER_ID: "a8207100-1234-4de9-acf9-f8242eb65711" };
const modern = { ...base, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", SUPABASE_SECRET_KEY: "sb_secret_test" };
const fakeJwt = (role, ref = "example") => "eyJhbGciOiJIUzI1NiJ9." + Buffer.from(JSON.stringify({ role, ref })).toString("base64url") + ".test";
const legacy = { ...base, SUPABASE_ANON_KEY: fakeJwt("anon"), SUPABASE_SERVICE_ROLE_KEY: fakeJwt("service_role") };
const user = fakeJwt("authenticated");

test("modern login uses only the publishable API key", () => {
  const r = backendRequest(resolveCredentials(modern), "/auth/v1/token?grant_type=password", { method: "POST" }, undefined, true);
  assert.equal(r.options.headers.get("apikey"), modern.SUPABASE_PUBLISHABLE_KEY);
  assert.equal(r.options.headers.get("authorization"), null);
});
test("modern user validation and logout use user bearer JWT, not a secret", () => {
  for (const path of ["/auth/v1/user", "/auth/v1/logout?scope=local"]) {
    const { options } = backendRequest(resolveCredentials(modern), path, {}, user, true);
    assert.equal(options.headers.get("apikey"), modern.SUPABASE_PUBLISHABLE_KEY);
    assert.equal(options.headers.get("authorization"), "Bearer " + user);
  }
});
test("modern REST uses secret only; caller cannot override auth headers", () => {
  const { options } = backendRequest(resolveCredentials(modern), "/rest/v1/rpc/workbridge_save_job", { headers: { Authorization: "Bearer wrong", apikey: "wrong", Cookie: "session=wrong", Prefer: "return=representation" }, redirect: "follow", cache: "force-cache" });
  assert.equal(options.headers.get("apikey"), modern.SUPABASE_SECRET_KEY);
  assert.equal(options.headers.get("authorization"), null);
  assert.equal(options.headers.get("cookie"), null);
  assert.equal(options.headers.get("prefer"), "return=representation");
  assert.equal(options.redirect, "error");
  assert.equal(options.cache, "no-store");
});
test("valid legacy configurations retain their original header behavior", () => {
  const c = resolveCredentials(legacy);
  assert.equal(c.legacy, true);
  assert.equal(backendRequest(c,"/rest/v1/workbridge_jobs").options.headers.get("authorization"), "Bearer " + legacy.SUPABASE_SERVICE_ROLE_KEY);
  assert.equal(backendRequest(c,"/auth/v1/user",{},user,true).options.headers.get("authorization"), "Bearer " + user);
});
test("modern pair wins over legacy; incomplete, empty and swapped pairs fail closed", () => {
  assert.equal(resolveCredentials({ ...legacy,...modern }).legacy,false);
  for (const env of [{ ...legacy, SUPABASE_PUBLISHABLE_KEY: "" }, { ...legacy, SUPABASE_SECRET_KEY: "" }, { ...legacy, SUPABASE_PUBLISHABLE_KEY: modern.SUPABASE_PUBLISHABLE_KEY }, { ...modern, SUPABASE_SECRET_KEY: modern.SUPABASE_PUBLISHABLE_KEY }, { ...modern, SUPABASE_SECRET_KEY: "sb_secret_bad key" }]) assert.throws(() => resolveCredentials(env));
});
test("legacy swapped roles, wrong project and malformed JWTs fail closed", () => {
  for (const env of [{ ...legacy, SUPABASE_ANON_KEY: fakeJwt("service_role"), SUPABASE_SERVICE_ROLE_KEY: fakeJwt("anon") }, { ...legacy, SUPABASE_SERVICE_ROLE_KEY: fakeJwt("service_role","other") }, { ...legacy, SUPABASE_ANON_KEY: "a.b.c" }]) assert.throws(() => resolveCredentials(env));
});
test("wrong project URL and invalid administrator ID fail closed", () => {
  for (const env of [{ ...modern, SUPABASE_URL: "https://example.supabase.co.evil.test" }, { ...modern, WORKBRIDGE_ADMIN_USER_ID: "admin" }]) assert.throws(() => resolveCredentials(env));
});
test("route traversal, wrong credential scope and opaque bearer tokens are rejected", () => {
  const c = resolveCredentials(modern);
  for (const p of ["https://example.invalid", "/rest/v1/../../auth/v1/user", "/rest/v1/%2e%2e/%2e%2e/auth/v1/user", "/rest/v1/x#secret", "/auth/v1/user"]) assert.throws(() => backendRequest(c,p));
  assert.throws(() => backendRequest(c,"/rest/v1/workbridge_jobs",{},user));
  assert.throws(() => backendRequest(c,"/auth/v1/user",{},modern.SUPABASE_SECRET_KEY,true));
  assert.equal(isUserToken("sb_secret_test"),false);
});
