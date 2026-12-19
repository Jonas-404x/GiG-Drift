/* Steht das Auto ganz in der Arbeitszone der Werkstatt und praktisch still? box = halbe Maße des Autos [Breite, Länge] */
export function parked(garage, s, box = [0.95, 2.3]) {
  const z = garage.zone, dx = s.x - z.center[0], dz = s.z - z.center[1];
  if (Math.abs(dx) + Math.abs(dz) > 12 || s.speed > 5 / 3.6) return false;
  const cross = [Math.cos(z.heading), -Math.sin(z.heading)], long = [Math.sin(z.heading), Math.cos(z.heading)], sh = Math.sin(s.heading), ch = Math.cos(s.heading);
  for (const u of [-box[0], box[0]])
    for (const v of [-box[1], box[1]]) {
      const x = dx + ch * u + sh * v, y = dz - sh * u + ch * v;
      if (Math.abs(x * cross[0] + y * cross[1]) > z.halfWidth || Math.abs(x * long[0] + y * long[1]) > z.halfLength) return false;
    }
  return true;
}
