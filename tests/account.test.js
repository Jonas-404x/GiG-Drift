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

test("Alter Kontoserver lässt neue Felder weg: das Regal auf dem Gerät flickt sie, der neue behält recht", async () => {
  const { mend } = await import("../public/js/mend.js"), T = require("../public/shared/drift-tune.js");
  const mine = { ...T.BASE, liv: "panda", wheel: "netz", steer: "wood", lift: -2, paint: "#111111" };
  const old = { ...T.BASE, lift: -3, paint: "#222222" };
  delete old.steer;
  const a = mend({ s15: old }, { s15: mine }, T.BASE);
  assert.deepEqual([a.looks.s15.liv, a.looks.s15.wheel, a.looks.s15.steer, a.looks.s15.lift, a.looks.s15.paint], ["panda", "netz", "wood", -3, "#222222"]);
  assert.deepEqual(Object.keys(a.fixed), ["s15"]);
  const b = mend({ s15: { ...old, steer: "" } }, { s15: mine }, T.BASE);
  assert.equal(b.looks.s15.liv, "");
  assert.deepEqual(b.fixed, {});
  assert.deepEqual(mend({ s15: old }, null, T.BASE).fixed, {});
});
