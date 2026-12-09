import test from "node:test";
import assert from "node:assert/strict";
import { notificationConfigured, sendApplicationNotification, sendStaffNotification } from "../lib/application-email.mjs";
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
  assert.deepEqual(result, {status:"accepted",providerId:"provider-id"});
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
  assert.deepEqual(await sendApplicationNotification(input,async()=>new Response("secret provider detail",{status:429})),{status:"failed",reason:"provider-http-429",retryable:true,retryAfter:60});
  assert.deepEqual(await sendApplicationNotification(input,async()=>{throw Error("secret");}),{status:"failed",reason:"provider-request-failed",retryable:true,retryAfter:60});
  assert.deepEqual(await sendApplicationNotification(input,async()=>Response.json({})),{status:"failed",reason:"provider-response-invalid",retryable:true,retryAfter:60});
});
test("stable idempotency key for the same persisted application", async () => {
  const keys=[], bodies=[];
  const mock = async (_,options)=>{keys.push(options.headers["Idempotency-Key"]);bodies.push(options.body);return Response.json({id:"ok"});};
  await sendApplicationNotification(input,mock);
  await sendApplicationNotification({...input,submissionId:input.submissionId.toUpperCase()},mock);
  assert.equal(keys[0],keys[1]);
  assert.equal(bodies[0],bodies[1]);
});

test("retryable provider responses respect bounded retry-after and permanent failures stop", async () => {
  for (const [status, name, retryable] of [[408,"timeout",true],[500,"internal",true],[409,"concurrent_idempotent_requests",true],[409,"invalid_idempotent_request",false],[400,"validation_error",false],[403,"validation_error",false]]) {
    const result=await sendApplicationNotification(input,async()=>Response.json({name,message:"private error"},{status,headers:{"retry-after":"180"}}));
    assert.deepEqual(result,{status:"failed",reason:"provider-http-"+status,retryable,retryAfter:180});
  }
  for (const [header,delay] of [["0",60],["999999",82800],["garbage",60]]) {
    const result=await sendApplicationNotification(input,async()=>new Response(null,{status:429,headers:{"retry-after":header}}));
    assert.equal(result.retryAfter,delay);
  }
});
test("configuration check prevents invalid sender and missing credentials", () => {
  assert.equal(notificationConfigured(input.apiKey,input.from,input.to),true);
  assert.equal(notificationConfigured(undefined,input.from,input.to),false);
  assert.equal(notificationConfigured(input.apiKey,"sender@example.com,other@example.com",input.to),false);
  assert.equal(notificationConfigured(input.apiKey,input.from,"company@example.com\n"),false);
});
test("malformed provider identifiers and ambiguous success remain retryable, not accepted", async () => {
  for (const id of ["", "contains spaces", "x".repeat(129)]) {
    const result=await sendApplicationNotification(input,async()=>Response.json({id}));
    assert.deepEqual(result,{status:"failed",reason:"provider-response-invalid",retryable:true,retryAfter:60});
  }
  assert.deepEqual(await sendApplicationNotification(input,async()=>new Response("not JSON")),{status:"failed",reason:"provider-request-failed",retryable:true,retryAfter:60});
});
test("removes line-break and bidirectional spoofing controls from applicant text", async () => {
  await sendApplicationNotification({...input,details:{...input.details,fullName:"A\u202eB\u2066C\r\nD"}},async(_,options)=>{
    const text=JSON.parse(options.body).text;
    assert.match(text,/Applicant: A B C  D/);
    assert.doesNotMatch(text,/[\u202e\u2066\r]/);
    return Response.json({id:"ok"});
  });
});

test("staff notification contains employer and hiring details, uses fixed recipient and distinct idempotency namespace", async () => {
  const staff={...input,adminUrl:"https://example.com/admin?kind=staff",details:{fullName:"Employer",companyName:"Example Company",email:"employer@example.net",phone:"08000000000",location:"Port Harcourt",role:"Drivers",count:"3",startDate:"2027-01-04",requirements:"Night shift\nBcc: untrusted@example.net",to:"untrusted@example.net",cv:"secret"}};
  const calls=[];
  const mock=async (_,options)=>{calls.push({key:options.headers["Idempotency-Key"],body:JSON.parse(options.body)});return Response.json({id:"staff-id"});};
  assert.deepEqual(await sendStaffNotification(staff,mock),{status:"accepted",providerId:"staff-id"});
  await sendStaffNotification({...staff,submissionId:staff.submissionId.toUpperCase()},mock);
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].key,"workbridge-staff/"+input.submissionId);
  const body=calls[0].body;
  assert.deepEqual(body.to,[input.to]);
  assert.equal(body.subject,"WorkBridge: New staff request");
  for (const literal of ["Contact name: Employer","Company: Example Company","Email: employer@example.net","Work location: Port Harcourt","Role needed: Drivers","Number of staff: 3","Preferred start date: 2027-01-04","Additional requirements: Night shift Bcc: untrusted@example.net","/admin?kind=staff"]) assert.ok(body.text.includes(literal),literal);
  assert.ok(!("attachments" in body)&&!("bcc" in body)&&!body.text.includes("secret"));
});
test("staff email shares safe provider retry handling and refuses missing identifiers", async () => {
  const staff={...input,details:{...input.details,companyName:"Example",location:"Port Harcourt",role:"Drivers",count:"2",startDate:"2027-01-04"}};
  assert.deepEqual(await sendStaffNotification(staff,async()=>new Response(null,{status:429,headers:{"retry-after":"120"}})),{status:"failed",reason:"provider-http-429",retryable:true,retryAfter:120});
  assert.deepEqual(await sendStaffNotification({...input,submissionId:null},async()=>assert.fail("unexpected fetch")),{status:"skipped",reason:"submission-reference-missing"});
});
test("application payload and key remain compatible with the existing outbox", async () => {
  await sendApplicationNotification(input,async(_,options)=>{
    assert.equal(options.headers["Idempotency-Key"],"workbridge-application/"+input.submissionId);
    assert.equal(JSON.parse(options.body).text,["A new job application has been received through the WorkBridge website.","","Applicant: Synthetic Applicant","Position: Engineer","Email: candidate@example.net","Phone: 08000000000","Application reference: "+input.submissionId,"","Review the full application and download the CV in the secure administrator dashboard:",input.adminUrl,"","This notification was generated automatically by WorkBridge."].join("\n"));
    return Response.json({id:"old-compatible"});
  });
});

test("incomplete historical staff records and invalid hiring dates do not send", async () => {
  const staff={...input,details:{...input.details,companyName:"Example",location:"Port Harcourt",role:"Drivers",count:"2",startDate:"2027-01-04"}};
  for(const patch of [{companyName:" "},{role:123},{count:"1.5"},{startDate:"2027-02-29"},{requirements:{"text":"wrong type"}}]){
    assert.deepEqual(await sendStaffNotification({...staff,details:{...staff.details,...patch}},async()=>assert.fail("unexpected send")),{status:"skipped",reason:"staff-details-invalid"});
  }
});
