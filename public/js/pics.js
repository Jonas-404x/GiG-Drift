/* Fertige Vorschaubilder bleiben auf dem Gerät (IndexedDB), damit die Garage beim nächsten Mal sofort Bilder zeigt.
   Der Schlüssel enthält das Aussehen des Autos und den Stand der Modelle: passt er nicht mehr, entsteht ein neues Bild. */
const MAX = 400;
const hash = (s) => {
  let a = 5381, b = 52711;
  for (let i = 0; i < s.length; i++) (a = (a * 33) ^ s.charCodeAt(i)), (b = (b * 31) ^ s.charCodeAt(i));
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};
// 2 = Stand der Aufnahme selbst: hochzählen, wenn sich Blickwinkel oder Licht ändern
const STAMP = "2" + hash(JSON.stringify(window.GiGDriftFiles || {}));
let db;
const open = () => (db ??= new Promise((ok, no) => {
  const r = indexedDB.open("gig-drift-pics", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("pics");
  r.onsuccess = () => ok(r.result);
  r.onerror = r.onblocked = () => no(r.error);
}).catch(() => null));
const done = (r) => new Promise((ok) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => ok(undefined))));
export async function recall(key) {
  const d = await open();
  return d ? done(d.transaction("pics").objectStore("pics").get(STAMP + hash(key))) : undefined;
}
export async function keep(key, url) {
  const d = await open();
  if (!d) return;
  const s = d.transaction("pics", "readwrite").objectStore("pics");
  s.put(url, STAMP + hash(key));
  const n = s.count();
  n.onsuccess = async () => {
    if (n.result < MAX) return;
    // Voll: alles von früheren Ständen raus, sonst von vorn anfangen
    const all = (await done(s.getAllKeys())) || [], old = all.filter((k) => !k.startsWith(STAMP));
    for (const k of old.length ? old : all) s.delete(k);
  };
}
