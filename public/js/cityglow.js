/* Abendlicht für Midori City, ohne die Kartendateien anzufassen: Lichtkegel unter den Laternen, Schein um die Lampen,
   Licht aus den Läden auf dem Gehweg. Dazu folgen Fuji und Meer der Uhrzeit. */
import * as THREE from "three";
import { hover } from "./hover.js";
import { canvasTex } from "./world.js";

const radial = (stops) => canvasTex(128, 128, (g, w) => {
  const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  for (const [at, a] of stops) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.clearRect(0, 0, w, w);
  g.fillStyle = r;
  g.fillRect(0, 0, w, w);
});
const light = (map, opacity) => hover(new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }), 0.45);

export function cityGlow({ city, root, inst, anim, M }) {
  const H = city.height, WARM = new THREE.Color("#ffb469"), COOL = new THREE.Color("#a9d4ff"), SHOP = new THREE.Color("#ffc98a");
  // Flach auf den Boden legen, auch am Hang
  const lay = (d, x, z, yaw) => {
    d.position.set(x, H(x, z) + 0.05, z);
    d.rotation.set(-Math.atan((H(x, z + 1.5) - H(x, z - 1.5)) / 3), 0, Math.atan((H(x + 1.5, z) - H(x - 1.5, z)) / 3));
    d.rotateY(yaw);
  };
  const lamps = city.props.filter((p) => p.kind === "lamp").map((p) => ({ x: p.x + p.tz * 2.21, z: p.z - p.tx * 2.21, color: p.variant > 0.65 ? COOL : WARM, yaw: Math.atan2(p.tx, p.tz) }));
  const pools = inst(new THREE.PlaneGeometry(19, 15).rotateX(-Math.PI / 2), light(radial([[0, 0.95], [0.16, 0.74], [0.4, 0.3], [0.7, 0.07], [1, 0]]), 0.34), lamps, (l, d) => lay(d, l.x, l.z, l.yaw), { color: (l) => l.color });
  pools.receiveShadow = false;
  pools.renderOrder = 1;

  const halo = new THREE.BufferGeometry(), at = [], col = [];
  for (const l of lamps) {
    at.push(l.x, H(l.x, l.z) + 7.9, l.z);
    col.push(l.color.r, l.color.g, l.color.b);
  }
  halo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  halo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  const shine = new THREE.Points(halo, new THREE.PointsMaterial({ map: radial([[0, 0.9], [0.08, 0.42], [0.3, 0.12], [1, 0]]), size: 5.2, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, fog: true }));
  root.add(shine);

  // Läden: warmes Licht fällt vor die Tür
  const spill = canvasTex(128, 64, (g, w, h) => {
    const fill = (grad, stops) => {
      for (const [p, a] of stops) grad.addColorStop(p, `rgba(255,255,255,${a})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    };
    g.clearRect(0, 0, w, h);
    fill(g.createLinearGradient(0, 0, 0, h), [[0, 0.3], [0.07, 1], [0.25, 0.55], [0.55, 0.2], [1, 0]]);
    // Links und rechts weich auslaufen
    g.globalCompositeOperation = "destination-in";
    fill(g.createLinearGradient(0, 0, w, 0), [[0, 0], [0.14, 1], [0.86, 1], [1, 0]]);
  });
  const shops = city.plots.filter((p) => ["block", "office", "izakaya", "store", "market"].includes(p.kind)), DEEP = 5.4;
  const doors = inst(new THREE.PlaneGeometry(1, DEEP).rotateX(-Math.PI / 2), light(spill, 0.42), shops, (p, d) => {
    const v = -(p.d + DEEP / 2);
    lay(d, p.x - p.tz * v, p.z + p.tx * v, Math.atan2(-p.tz, p.tx) + Math.PI);
    d.scale.x = p.w * 2 + 1.5;
  }, { color: () => SHOP });
  if (doors) (doors.receiveShadow = false), (doors.renderOrder = 1);

  // Schaufenster von innen beleuchtet: hellt auf, was dort schon steht, statt es zu überdecken
  const window_ = canvasTex(128, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const r = g.createLinearGradient(0, 0, 0, h);
    for (const [p, c] of [[0, 0], [0.08, 1], [0.6, 0.72], [0.93, 0.4], [1, 0]]) r.addColorStop(p, `rgb(${[255, 255, 255].map((v) => Math.round(v * c)).join()})`);
    g.fillStyle = r;
    g.fillRect(0, 0, w, h);
  });
  const inner = new THREE.MeshBasicMaterial({ map: window_, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor });
  const panes = inst(new THREE.PlaneGeometry(1, 1), inner, shops, (p, d) => {
    const v = p.d + 0.42, x = p.x + p.tz * v, z = p.z - p.tx * v;
    d.position.set(x, H(x, z) + 1.75, z);
    d.rotation.y = Math.atan2(p.tz, -p.tx);
    d.scale.set(p.w * 2 - 0.4, 2.7, 1);
  });
  if (panes) {
    panes.receiveShadow = false;
    panes.renderOrder = 2;
    // Je dunkler es draußen ist, desto mehr hebt sich der Laden ab
    anim.push(() => (panes.visible = !!M.lit) && inner.color.set("#ffc27a").multiplyScalar(1.6 + 7 * (M.night || 0)));
  }

  root.traverse((o) => {
    const m = o.material;
    if (o.name.startsWith("Fuji")) m.userData.far = true;
    else if (m?.isShaderMaterial && m.uniforms.time && m.fragmentShader.includes("#include <tonemapping_fragment>")) {
      M.sea = m.uniforms.amb = { value: 1 };
      m.fragmentShader = m.fragmentShader.replace("uniform float time;", "uniform float time,amb;").replace("#include <tonemapping_fragment>", "gl_FragColor.rgb*=mix(vec3(.55,.75,1.25),vec3(1.),smoothstep(.2,.9,amb))*amb;\n      #include <tonemapping_fragment>");
    }
  });
  anim.push(() => (shine.visible = !!M.lit));
}
