"use strict";
/* Schreibt public/shared/drift-files.js: zu jeder Modelldatei die ersten Stellen ihrer Prüfsumme.
   Das Spiel hängt sie an die Adresse. So passt die Datei im Zwischenspeicher des Browsers immer zum Programm.
   Nach jeder Änderung an public/models aufrufen: npm run stamp (ein Test prüft, ob es vergessen wurde). */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const ROOT = path.join(__dirname, "../public"), OUT = path.join(ROOT, "shared/drift-files.js");
function stamps(dir = path.join(ROOT, "models"), pre = "") {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => {
    if (e.isDirectory()) return stamps(path.join(dir, e.name), pre + e.name + "/");
    if (!/\.(glb|json)$/.test(e.name)) return [];
    let data = fs.readFileSync(path.join(dir, e.name));
    // Git kann Zeilenenden in Textdateien umstellen: die Prüfsumme soll davon nicht abhängen
    if (e.name.endsWith(".json")) data = Buffer.from(data.toString("utf8").replace(/\r\n/g, "\n"));
    return [[pre + e.name, crypto.createHash("sha256").update(data).digest("hex").slice(0, 10)]];
  });
}
const text = () => `/* Erzeugt mit "npm run stamp", nicht von Hand ändern. */\nglobalThis.GiGDriftFiles = ${JSON.stringify(Object.fromEntries(stamps()), null, 1)};\n`;
module.exports = { text, OUT };
if (require.main === module) fs.writeFileSync(OUT, text()), console.log("Geschrieben:", OUT);
