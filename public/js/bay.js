/* Kita Works: Arbeitsplatz am Boden und schwebendes Schild, damit man schon von der Straße sieht, wo man sein Auto umbaut */
import * as THREE from "three";
import { canvasTex } from "./world.js";
import { onGround } from "./car.js";
const { clamp } = THREE.MathUtils;

const badge = () => canvasTex(256, 256, (g) => {
  g.fillStyle = "rgba(20,12,10,.9)";
  g.beginPath();
  g.arc(128, 128, 122, 0, 7);
  g.fill();
  g.fillStyle = "#e8452a";
  g.beginPath();
  g.arc(128, 128, 106, 0, 7);
  g.fill();
  // Derselbe Schraubenschlüssel wie auf der Karte, aus dem 24er-Raster
  g.translate(50, 50);
  g.scale(6.5, 6.5);
  g.strokeStyle = "#fff6ec";
  g.lineWidth = 2.1;
  g.lineJoin = g.lineCap = "round";
  g.stroke(new Path2D(WRENCH));
});
export const WRENCH = "M20.5 7.2a5.3 5.3 0 0 1-7 6.4L6.900 20.200a2.200 2.200 0 0 1-3.100-3.100l6.600-6.600a5.300 5.300 0 0 1 6.400-7L13.700 6.600l.7 3 3 .7z";

export class Bay {
  constructor(scene, garage) {
    const z = garage.zone, w = z.halfWidth + 0.25, l = z.halfLength + 0.25;
    this.at = new THREE.Vector3(z.center[0], garage.floor, z.center[1]);
    this.group = new THREE.Group();
    this.group.position.copy(this.at);
    this.group.rotation.y = z.heading;
    this.u = { size: { value: new THREE.Vector2(w, l) }, t: { value: 0 }, on: { value: 0 }, k: { value: 1 } };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(w * 2 + 1, l * 2 + 1).rotateX(-Math.PI / 2), onGround(new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      vertexShader: "varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      // Der Hallenboden ist sehr hell: ohne viel Deckkraft bliebe vom Orange nichts übrig
      fragmentShader: `uniform vec2 size; uniform float t,on,k; varying vec2 p;
        void main(){
          vec2 q=abs(p)-size+.5; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.5, a=fwidth(d)+.004;
          // Vier kräftige Ecken, dazwischen eine dünne Linie; innen läuft ein Lichtband durch
          float e=abs(d+.12), corner=step(size.x-1.2,abs(p.x))*step(size.y-1.7,abs(p.y)), w=mix(.045,.15,corner), inside=step(d,-.12);
          float line=1.-smoothstep(w-a,w+a,e), glow=exp(-e*3.)*.7;
          float wave=(1.-smoothstep(.04,.2,abs(fract(p.y*.2-t*.4)-.5)))*inside*(1.-on)*.75;
          float m=max(line,glow)*mix(.75+.25*sin(t*3.2),1.,on)+wave+on*.38*inside;
          gl_FragColor=vec4(mix(vec3(1.,.13,.04),vec3(1.,.3,.06),on)*1.25,clamp(m,0.,1.)*k);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })));
    this.floor.position.y = 0.03;
    this.floor.renderOrder = 1;
    this.sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: badge(), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    this.group.add(this.floor, this.sign);
    scene.add(this.group);
    this.t = 0;
  }
  /* near = Abstand des nächsten Fahrers, ready = steht richtig, busy = es wird gerade geschraubt */
  update(dt, near, ready, busy) {
    this.t += dt;
    const e = 1 - Math.exp(-dt * 7), show = busy ? 0 : clamp((95 - near) / 20, 0, 1);
    this.u.t.value = this.t;
    this.u.on.value += ((ready ? 1 : 0) - this.u.on.value) * e;
    this.u.k.value += (show - this.u.k.value) * e;
    this.group.visible = this.u.k.value > 0.01;
    const s = 0.75 + clamp(near / 60, 0, 1) * 0.9;
    this.sign.scale.set(s, s, 1);
    this.sign.position.y = 2.5 + Math.sin(this.t * 1.8) * 0.09;
    // Steht man darunter, zeigt die Karte am Bildrand den Weg, das Schild wäre nur im Bild
    this.sign.material.opacity = this.u.k.value * clamp((near - 4) / 5, 0, 1);
  }
  dispose() {
    this.group.removeFromParent();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.sign.material.map.dispose();
    this.sign.material.dispose();
  }
}
