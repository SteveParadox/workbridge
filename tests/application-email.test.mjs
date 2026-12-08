import test from "node:test";
import assert from "node:assert/strict";
import { sendApplicationNotification } from "../lib/application-email.mjs";
const input = {
  apiKey: "re_test_synthetic", from: "notifications@example.com", to: "company@example.com",
  submissionId: "a8207100-1234-4de9-acf9-f8242eb65711",
  details: { fullName: "Synthetic Applicant", position: "Engineer", email: "candidate@example.net", phone: "08000000000" },
  adminUrl: "https://example.com/admin?kind=application"
};
test("sends a fixed-recipient text notification using the persisted application ID; no CV or user-controlled headers", async () => {
  let request;
  const result = await sendApplicationNotification({...input, details: {...input.details, fullName: "Name\nBcc: other@example.org", to: "other@example.org", cv: "private-file"}}, async (url, options) => {
    request = {url, ...options, body: JSON.parse(options.body)};
    return Response.json({id: "provider-id"});
  });
  assert.deepEqual(result, {status:"accepted"});
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.method, "POST");
  assert.equal(request.redirect, "error");
  assert.equal(request.headers["Idempotency-Key"], "workbridge-application/" + input.submissionId);
  assert.deepEqual(request.body.to, [input.to]);
  assert.equal(request.body.from, "WorkBridge <notifications@example.com>");
  assert.equal(request.body.subject, "WorkBridge: New job application");
  assert.match(request.body.text, /Applicant: Name Bcc: other@example.org/);
  assert.match(request.body.text, /Position: Engineer/);
  assert.match(request.body.text, /candidate@example.net/);
  assert.ok(!request.body.text.includes("private-file"));
  assert.ok(!("attachments" in request.body));
  assert.ok(!("bcc" in request.body));
  assert.ok(request.signal instanceof AbortSignal);
});
test("missing configuration, invalid sender and missing persisted ID do not send", async () => {
  const never = async () => { assert.fail("unexpected fetch"); };
  for (const [patch, reason] of [
    [{apiKey:undefined}, "email-not-configured"],
    [{from:" "}, "email-not-configured"],
    [{from:"bad\nBcc: x@example.com"}, "email-address-invalid"],
    [{submissionId:null}, "submission-reference-missing"],
    [{submissionId:"invalid"}, "submission-reference-missing"]
  ]) assert.deepEqual(await sendApplicationNotification({...input,...patch},never),{status:"skipped",reason});
});
test("provider rejection and timeout are safe non-throwing failures", async () => {
  assert.deepEqual(await sendApplicationNotification(input,async()=>new Response("secret provider detail",{status:429})),{status:"failed",reason:"provider-http-429"});
  assert.deepEqual(await sendApplicationNotification(input,async()=>{throw Error("secret");}),{status:"failed",reason:"provider-request-failed"});
  assert.deepEqual(await sendApplicationNotification(input,async()=>Response.json({})),{status:"failed",reason:"provider-response-invalid"});
});
test("stable idempotency key for the same persisted application", async () => {
  const keys=[], bodies=[];
  const mock = async (_,options)=>{keys.push(options.headers["Idempotency-Key"]);bodies.push(options.body);return Response.json({id:"ok"});};
  await sendApplicationNotification(input,mock);
  await sendApplicationNotification({...input,submissionId:input.submissionId.toUpperCase()},mock);
  assert.equal(keys[0],keys[1]);
  assert.equal(bodies[0],bodies[1]);
});
