/* Potato-Modus für schwache Rechner: dieselben Formen, aber das billigste Licht, das es gibt.
   Werkstoffe mit Spiegelungen werden gegen einfache getauscht. Farben werden geteilt, nicht kopiert:
   wer später die Lackfarbe ändert, ändert beide. */
import * as THREE from "three";
const made = new WeakMap();
const SAME = ["map", "emissiveMap", "emissiveIntensity", "vertexColors", "transparent", "opacity", "alphaTest", "side", "depthWrite", "depthTest", "polygonOffset", "polygonOffsetFactor", "polygonOffsetUnits", "blending", "fog", "stencilWrite", "stencilFunc", "stencilRef", "stencilZPass", "visible"];
function plain(m) {
  if (!m.isMeshStandardMaterial) return m;
  if (made.has(m)) return made.get(m);
  const shiny = m.clearcoat > 0 || m.metalness > 0.5 && m.roughness < 0.4, o = shiny ? new THREE.MeshPhongMaterial({ shininess: 60, specular: 0x555555 }) : new THREE.MeshLambertMaterial();
  for (const k of SAME) o[k] = m[k];
  o.color = m.color;
  o.emissive = m.emissive;
  o.name = m.name;
  o.userData = m.userData;
  // Eigene Schattierer (Lampen, Reifenschnitt, Fassaden) hängen an Bausteinen, die es in beiden gibt
  o.onBeforeCompile = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  o.customProgramCacheKey = () => "potato" + key.call(m);
  made.set(m, o);
  m.addEventListener("dispose", () => o.dispose());
  return o;
}
export function cheapen(root) {
  root.traverse((o) => {
    if (o.isMesh && o.material) {
      o.material = Array.isArray(o.material) ? o.material.map(plain) : plain(o.material);
      o.castShadow = o.receiveShadow = false;
    }
  });
}
