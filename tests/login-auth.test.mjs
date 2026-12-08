import test from "node:test";
import assert from "node:assert/strict";
import { evaluateLoginResponse } from "../lib/login-auth.mjs";
const admin = "a8207100-1234-4de9-acf9-f8242eb65711";
const token = "abc.def.ghi";
const payload = {access_token:token,user:{id:admin},expires_in:3600};
const verify = async value => value === token;
const never = async () => { assert.fail("unexpected token verification"); };
test("only the expected administrator with a verified token receives a bounded session", async () => {
  assert.deepEqual(await evaluateLoginResponse(Response.json({...payload,expires_in:7200}),admin,verify),{kind:"authenticated",token,maxAge:3600});
  assert.deepEqual(await evaluateLoginResponse(Response.json({...payload,user:{id:"other"}}),admin,never),{kind:"rejected",reason:"administrator-mismatch"});
  assert.deepEqual(await evaluateLoginResponse(Response.json(payload),admin,async()=>false),{kind:"rejected",reason:"session-verification-rejected"});
});
test("malformed success responses are unavailable, not invalid credentials", async () => {
  for (const [data,reason] of [[{},"provider-token-invalid"],[{...payload,user:null},"provider-user-invalid"],[{...payload,expires_in:"3600"},"session-expiry-invalid"],[{...payload,expires_in:0},"session-expiry-invalid"]]) {
    assert.deepEqual(await evaluateLoginResponse(Response.json(data),admin,never),{kind:"unavailable",reason});
  }
  assert.deepEqual(await evaluateLoginResponse(new Response("broken"),admin,never),{kind:"unavailable",reason:"provider-token-invalid"});
});
test("known provider codes are classified without logging arbitrary response fields", async () => {
  for (const [status,code,kind,reason] of [[400,"invalid_credentials","rejected","provider-invalid_credentials"],[400,"over_request_rate_limit","limited","provider-over_request_rate_limit"],[400,"email_provider_disabled","unavailable","provider-email_provider_disabled"],[400,"secret arbitrary value","rejected","provider-rejected-400"],[503,"secret","unavailable","provider-http-unavailable"],[429,"secret","limited","provider-rate-limit"]]) {
    assert.deepEqual(await evaluateLoginResponse(Response.json({error_code:code,msg:"secret"}, {status}),admin,never),{kind,reason});
  }
});
test("verification transport failures propagate and cannot create a session", async () => {
  await assert.rejects(evaluateLoginResponse(Response.json(payload),admin,async()=>{throw Error("network");}),/network/);
});
