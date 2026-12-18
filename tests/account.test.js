"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { mountAccounts } = require("../account-proxy");
test("account proxy allows only account routes and forwards the bearer token", async t => {
  const app = express(); const calls = [];
  mountAccounts(app, { base: "https://example.test", fetcher: async (url, opts) => {
    calls.push({ url: String(url), opts }); return new Response(JSON.stringify({ ok: true, drift: { car: "s15" } }));
  } });
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port + "/api/account";
  assert.equal((await fetch(base + "/drift")).status, 401);
  assert.equal((await fetch(base + "/profile", { headers: { Authorization: "Bearer token" } })).status, 404);
  assert.equal((await fetch(base + "/drift", { method:"POST", headers:{ Authorization:"Bearer token", Origin:"https://other.test", "Content-Type":"application/json" }, body:"{}" })).status, 403);
  const response = await fetch(base + "/drift", { method:"POST", headers:{ Authorization:"Bearer token", "Content-Type":"application/json" }, body:JSON.stringify({ car:"m3" }) });
  assert.equal(response.status, 200); assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://example.test/api/drift"); assert.equal(calls[0].opts.headers.Authorization, "Bearer token"); assert.equal(JSON.parse(calls[0].opts.body).car, "m3");
});
