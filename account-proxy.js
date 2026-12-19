"use strict";
const express = require("express");
/* Reicht die Kontoanfragen des Spiels an den Server von GiG Games weiter. Dort liegen Konten und Garagen. */
const BASE = () => process.env.GIG_ACCOUNT_URL || "https://gig-games.onrender.com";
const PATHS = new Map([
  ["GET /config", "/api/config"], ["GET /me", "/api/me"],
  ["GET /username", "/api/username"], ["POST /register/start", "/api/register/start"],
  ["POST /register", "/api/register"], ["GET /drift", "/api/drift"], ["POST /drift", "/api/drift"]
]);
function mountAccounts(app, { base = BASE(), fetcher = fetch } = {}) {
  const origin = new URL(base);
  if (origin.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(origin.hostname)) throw Error("GIG_ACCOUNT_URL requires HTTPS");
  const limits = new Map();
  app.use("/api/account", express.json({ limit: "24kb" }), async (req, res) => {
    res.set("Cache-Control", "no-store");
    const now = Date.now(), key = req.ip;
    let bucket = limits.get(key);
    if (!bucket || now - bucket.at > 60000) limits.set(key, bucket = { at: now, n: 0 });
    if (limits.size > 2000) for (const [k,v] of limits) if (now - v.at > 60000) limits.delete(k);
    if (++bucket.n > 60) return res.status(429).json({ ok:false, error:"Zu viele Anfragen. Bitte kurz warten." });
    const path = PATHS.get(req.method + " " + req.path);
    if (!path) return res.status(404).json({ ok: false, error: "Nicht gefunden." });
    if (req.method !== "GET" && req.headers.origin) {
      try { if (new URL(req.headers.origin).host !== req.headers.host) throw Error(); }
      catch { return res.status(403).json({ ok: false, error: "Ungültiger Ursprung." }); }
    }
    const token = req.headers.authorization;
    if (path !== "/api/config" && path !== "/api/username" && (!token || !/^Bearer [^\s]{1,8000}$/.test(token))) return res.status(401).json({ ok: false, error: "Bitte anmelden." });
    try {
      const url = new URL(path, origin);
      if (path === "/api/username") url.searchParams.set("name", String(req.query.name || "").slice(0, 40));
      const response = await fetcher(url, { method: req.method, headers: { ...(token ? { Authorization: token } : {}), ...(req.method === "POST" ? { "Content-Type": "application/json" } : {}) }, body: req.method === "POST" ? JSON.stringify(req.body || {}) : undefined, redirect: "error", signal: AbortSignal.timeout(55000) }); // aufwachen dauert auf Render bis zu einer Minute
      const data = await response.json();
      if (!response.ok) console.error("Konto", req.method, path, response.status, data.error || "");
      res.status(response.status).json(path === "/api/config" && response.ok ? { enabled: data.enabled, firebase: data.firebase } : data);
    } catch (e) { console.error("Konto", req.method, path, "keine Antwort:", e.name, e.message); res.status(503).json({ ok: false, error: "Der Kontodienst wacht gerade auf." }); }
  });
}
async function verifyPlayer(token, base = BASE()) {
  if (typeof token !== "string" || !/^[^\s]{1,8000}$/.test(token)) throw Error("Bitte anmelden.");
  const response = await fetch(new URL("/api/me", base), { headers: { Authorization: "Bearer " + token }, redirect: "error", signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok || !data.profile?.uid || !data.profile?.username) throw Error(data.error || "Anmeldung fehlgeschlagen.");
  return { uid: data.profile.uid, username: data.profile.username };
}
module.exports = { mountAccounts, verifyPlayer };

