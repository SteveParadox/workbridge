import test from "node:test";
import assert from "node:assert/strict";
import { permitsOrigin } from "../lib/site-origin.mjs";
const apex = "https://workbridgeconsultingng.com";
const www = "https://www.workbridgeconsultingng.com";
const check = (origin, configured = undefined, production = true, target = www + "/api/admin/session") =>
  permitsOrigin(origin,target,configured,apex,production);

test("both official HTTPS hosts are accepted with either production setting", () => {
  for (const config of [undefined, apex, www, www + "/"]) {
    assert.equal(check(apex,config),true);
    assert.equal(check(www,config),true);
  }
});
test("unrelated and malformed origins stay blocked", () => {
  for (const origin of [null,"","null","http://www.workbridgeconsultingng.com","https://www.workbridgeconsultingng.com.evil.test","https://evil.test","https://x.workbridgeconsultingng.com","https://www.workbridgeconsultingng.com:444",www+"/",www+", "+apex]) assert.equal(check(origin),false);
});
test("preview configuration does not implicitly allow production origins", () => {
  const preview = "https://example-preview.vercel.app";
  assert.equal(check(preview,preview),true);
  assert.equal(check(www,preview),false);
  assert.equal(check(apex,preview),false);
});
test("invalid production settings fail closed", () => {
  for (const config of ["", "http://workbridgeconsultingng.com", www+"/admin", "https://user@workbridgeconsultingng.com", www+"?a=b"]) assert.equal(check(www,config),false);
});
test("development allows exact loopback origin, not arbitrary request hosts", () => {
  assert.equal(check("http://localhost:3000",undefined,false,"http://localhost:3000/api/admin/session"),true);
  assert.equal(check("http://localhost:3000",undefined,true,"http://localhost:3000/api/admin/session"),false);
  assert.equal(check("https://evil.test",undefined,false,"https://evil.test/api/admin/session"),false);
});

import nextConfig from "../next.config.mjs";
test("admin response referrer policy preserves native same-origin form POST Origin", async () => {
  const routes = await nextConfig.headers();
  for (const source of ["/admin/:path*", "/api/admin/:path*"]) {
    const route = routes.find(rule => rule.source === source);
    assert.ok(route);
    assert.equal(route.headers.find(h => h.key.toLowerCase() === "referrer-policy")?.value, "same-origin");
    assert.equal(route.headers.find(h => h.key.toLowerCase() === "x-frame-options")?.value, "DENY");
  }
  assert.equal(check("null"), false);
  assert.equal(check(www), true);
});
