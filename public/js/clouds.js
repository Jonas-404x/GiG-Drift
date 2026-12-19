/* Ziehende Wolken am Himmel: ein kachelndes Rauschbild, im Himmel mehrfach überlagert, zur Sonne hin heller.
   Wird in das Material der Himmelskugel eingesetzt, kostet also nur dort etwas, wo man Himmel sieht. */
import * as THREE from "three";

function noiseTexture(n = 256) {
  const data = new Uint8Array(n * n * 4), hash = (x, y, s) => {
    const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
    return v - Math.floor(v);
  }, ease = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0, a = 0.5, f = 8;
    for (let o = 0; o < 5; o++, a /= 2, f *= 2) {
      const px = (x / n) * f, py = (y / n) * f, ix = Math.floor(px), iy = Math.floor(py), fx = ease(px - ix), fy = ease(py - iy), h = (i, j) => hash((ix + i) % f, (iy + j) % f, o);
      v += a * ((h(0, 0) * (1 - fx) + h(1, 0) * fx) * (1 - fy) + (h(0, 1) * (1 - fx) + h(1, 1) * fx) * fy);
    }
    data.fill(Math.round(v * 255), (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
let shared = null;

export function addClouds(material) {
  const u = { tNoise: { value: (shared ??= noiseTexture()) }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uLight: { value: new THREE.Color(1, 1, 1) }, uDark: { value: new THREE.Color(0.5, 0.5, 0.6) }, uCover: { value: 0.5 } };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vDir;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDir = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vDir;
      uniform sampler2D tNoise; uniform float uTime, uCover; uniform vec3 uSun, uLight, uDark;
      float puff( vec2 p ) {
        float big = texture2D( tNoise, p * .11 + uTime * .00025 ).x, mid = texture2D( tNoise, p * .37 + vec2( uTime * .0006, .3 ) ).x, fine = texture2D( tNoise, p * 1.35 + vec2( .7, uTime * .001 ) ).x;
        return big * .62 + mid * .28 + fine * .1;
      }`).replace("#include <map_fragment>", `#include <map_fragment>
      vec3 dir = normalize( vDir );
      if ( dir.y > .015 ) {
        vec2 p = dir.xz / ( dir.y + .13 );
        float d = puff( p ), edge = mix( .64, .4, uCover ), a = smoothstep( edge, edge + .17, d );
        // Ein Schritt zur Sonne: ist dort dichtere Wolke, liegt diese Stelle im Schatten
        float shade = clamp( .62 + ( d - puff( p + normalize( uSun.xz + 1e-3 ) * .22 ) ) * 4.5 - ( d - edge ) * .9, 0., 1. );
        float near = pow( max( dot( dir, uSun ), 0. ), 9. );
        vec3 c = mix( uDark, uLight, shade ) * ( 1. + near * .55 ) + uLight * near * ( 1. - a ) * .35;
        diffuseColor.rgb = mix( diffuseColor.rgb, c, a * .92 * smoothstep( .015, .16, dir.y ) );
      }`);
  };
  material.userData.clouds = u;
  return u;
}
/* Farben aus der Tageszeit: L = Ergebnis von lookAt() */
export function tintClouds(u, L) {
  u.uSun.value.set(...L.dir).normalize();
  const night = L.night || 0, k = L.plain ? (night ? 0.35 : 1) : L.amb;
  u.uLight.value.set(L.cloud || (night ? "#5a5c8c" : "#ffd0b0")).multiplyScalar(0.35 + Math.min(1, k) * 0.72);
  u.uDark.value.set(L.mid).lerp(new THREE.Color(L.low), 0.35).multiplyScalar(0.55 + Math.min(1, k) * 0.35);
  u.uCover.value = night > 0.5 ? 0.35 : 0.55;
}
