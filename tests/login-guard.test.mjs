import test from "node:test";
import assert from "node:assert/strict";
import { loginBucket, parseReservation, parseLoginForm } from "../lib/login-guard.mjs";
const env={VERCEL:"1"}, key="synthetic-test-key";
const bucket=(ip,extra={})=>loginBucket(new Headers({"x-vercel-forwarded-for":ip,...extra}),env,key);
test("trusted IP only, stable hashes, unrelated headers cannot change bucket",()=>{
  assert.equal(bucket("192.0.2.1"),bucket("192.0.2.1",{"x-forwarded-for":"203.0.113.1","x-real-ip":"203.0.113.2"}));
  assert.notEqual(bucket("192.0.2.1"),bucket("192.0.2.2"));
  assert.match(bucket("192.0.2.1"),/^[0-9a-f]{64}$/);
  assert.equal(bucket("garbage"),bucket("192.0.2.1, 192.0.2.2"));
  assert.equal(loginBucket(new Headers({"x-vercel-forwarded-for":"192.0.2.1"}),{},key),bucket("garbage"));
});
test("IPv6 aliases and /64 rotate into same bucket, IPv4-mapped addresses match",()=>{
  assert.equal(bucket("2001:db8:1:2::1"),bucket("2001:0db8:0001:0002:ffff::2"));
  assert.notEqual(bucket("2001:db8:1:2::1"),bucket("2001:db8:1:3::1"));
  assert.equal(bucket("::ffff:192.0.2.1"),bucket("192.0.2.1"));
});
test("reservation requires explicit decision and valid reservation or retry interval",()=>{
  const attempt="a8207100-1234-4de9-acf9-f8242eb65711";
  assert.deepEqual(parseReservation({allowed:true,attempt}),{allowed:true,attempt});
  assert.deepEqual(parseReservation({allowed:false,retry_after:900}),{allowed:false,retryAfter:900});
  for(const x of [null,{}, {allowed:true}, {allowed:true,attempt:"bad"}, {allowed:false,retry_after:0}, {allowed:false,retry_after:901}, {allowed:false,retry_after:"10"}]) assert.throws(()=>parseReservation(x));
});

test("malformed, ambiguous and oversized form bodies are rejected before reservation",()=>{
  for (const x of ["", "email=a%40b.com", "email=a%40b.com&password=x&password=y", "email=a%40b.com&password=%FF", "email=a%40b.com&password=%ZZ", "email=a%40b.com&password=x&extra=y", "email=no-address&password=x", "email=a%40b.com&password=%00", "email=a%40b.com&password="+"x".repeat(257)]) assert.equal(parseLoginForm(x),null);
  assert.deepEqual(parseLoginForm("email=+admin%40example.com+&password=+a%2Bb%25+"),{email:"admin@example.com",password:" a+b% "});
});


test("mobile email capitalization and whitespace normalize without changing password bytes", () => {
  const password = " AbC+%🔒é! ";
  const body = new URLSearchParams({email: "\u00a0ADMIN@Example.COM ", password}).toString();
  assert.deepEqual(parseLoginForm(body), {email: "admin@example.com", password});
  assert.deepEqual(parseLoginForm(new URLSearchParams({email: "Admin@Example.COM", password: "MiXeD Case"}).toString()), {email: "admin@example.com", password: "MiXeD Case"});
  assert.equal(parseLoginForm("email=Admin%40example.com&password=x&email=other%40example.com"), null);
  assert.equal(parseLoginForm("email=Admin%40example.com&password=%00"), null);
});
