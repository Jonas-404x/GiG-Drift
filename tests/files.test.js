"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { text, OUT } = require("../tools/stamp");
test("Prüfsummen der Modelle sind aktuell (sonst: npm run stamp)", () => {
  assert.equal(fs.readFileSync(OUT, "utf8").replace(/\r\n/g, "\n"), text());
});
test("jedes Auto hat ein fertiges Bild für die Garage", () => {
  const ids = fs.readdirSync(path.join(__dirname, "../public/models")).filter((f) => /^[a-z0-9]+\.json$/.test(f)).map((f) => f.slice(0, -5));
  for (const id of ids) if (fs.existsSync(path.join(__dirname, `../public/models/${id}_far.glb`))) assert.ok(fs.existsSync(path.join(__dirname, `../public/img/cars/${id}.webp`)), id);
});
