/* Garage aus der Cloud mit dem Regal auf diesem Gerät abgleichen. Ein älterer Kontoserver kennt neue Felder nicht und lässt sie weg
   oder setzt sie auf Serie: dann gilt, was hier zuletzt eingestellt war. Kennt er sie, hat die Cloud immer recht.
   NEW = ein Feld, das erst der neue Server mitschickt. Liefert { looks, fixed: nur die geflickten Autos }. */
const NEW = "steer";
export function mend(cloud, shelf, base) {
  const looks = { ...cloud }, fixed = {};
  for (const [car, mine] of Object.entries(shelf || {})) {
    const c = cloud?.[car];
    if (c && NEW in c) continue;
    const l = { ...mine };
    for (const k in c) if (!(k in mine) || c[k] !== (base[k] ?? null)) l[k] = c[k];
    if (Object.keys(l).some((k) => l[k] !== c?.[k])) looks[car] = fixed[car] = l;
  }
  return { looks, fixed };
}
