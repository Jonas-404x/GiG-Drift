/* Weiche Schatten dort, wo Flächen aneinanderstoßen: unter Autos, an Bordsteinen, in Fensternischen und unter Vordächern.
   Dazu spiegelt feuchter Asphalt bei Nacht Lichter und Häuser.
   Gerechnet wird allein aus der Tiefe des fertigen Bildes, in halber Auflösung, danach weichgezeichnet ohne Kanten zu verwischen. */
import * as THREE from "three";
import { Pass, FullScreenQuad } from "three/addons/postprocessing/Pass.js";

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }";
const DEPTH = `
  uniform sampler2D tDepth; uniform mat4 uInv; varying vec2 vUv;
  vec3 at( vec2 uv ) { vec4 p = uInv * vec4( uv * 2. - 1., texture2D( tDepth, uv ).x * 2. - 1., 1. ); return p.xyz / p.w; }`;
const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export class CornerShade extends Pass {
  constructor(gfx) {
    super();
    this.gfx = gfx;
    this.needsSwap = false;
    const o = { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(4, 4, o);
    this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const base = () => ({ tDepth: { value: null }, uInv: { value: new THREE.Matrix4() } });
    this.shade = mat(`${DEPTH}
      uniform vec2 uPix; uniform float uFocal;
      void main() {
        float d = texture2D( tDepth, vUv ).x;
        vec3 p = at( vUv );
        float far = -p.z;
        if ( d >= 1. || far > 170. ) { gl_FragColor = vec4( 1., 0., 0., 1. ); return; }
        // Flächenrichtung aus den Nachbarn, je Achse von der Seite mit dem kleineren Sprung
        vec3 l = p - at( vUv - vec2( uPix.x, 0. ) ), r = at( vUv + vec2( uPix.x, 0. ) ) - p, b = p - at( vUv - vec2( 0., uPix.y ) ), t = at( vUv + vec2( 0., uPix.y ) ) - p;
        vec3 n = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( b.z ) < abs( t.z ) ? b : t ) );
        float R = mix( 1.1, 4., smoothstep( 6., 60., far ) );
        float px = clamp( R * uFocal / far, 3. * uPix.y, .16 );
        float turn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) * 6.2831853;
        float sum = 0.;
        for ( int i = 0; i < 12; i ++ ) {
          float k = ( float( i ) + .5 ) / 12., a = turn + k * 6.2831853 * 3.;
          vec2 uv = vUv + vec2( cos( a ) * uPix.x / uPix.y, sin( a ) ) * px * k;
          if ( uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. ) continue;
          vec3 v = at( uv ) - p;
          float q = dot( v, v ), s = max( dot( v, n ) - .012 * far * .25 - .01, 0. );
          float w = max( 1. - q / ( R * R ), 0. );
          sum += w * w * s / ( sqrt( q ) + .02 );
        }
        float ao = clamp( 1. - sum / 12. * 11., 0., 1. );
        gl_FragColor = vec4( mix( ao, 1., smoothstep( 90., 170., far ) ), 0., 0., 1. );
      }`, { ...base(), uPix: { value: new THREE.Vector2() }, uFocal: { value: 1 } });
    this.blur = mat(`${DEPTH}
      uniform sampler2D tAo; uniform vec2 uStep;
      void main() {
        float z = at( vUv ).z, sum = 0., all = 0.;
        for ( int i = -3; i <= 3; i ++ ) {
          vec2 uv = vUv + uStep * float( i );
          float w = exp( -float( i * i ) / 7. - abs( at( uv ).z - z ) * 18. / ( 1. - z * .25 ) );
          sum += texture2D( tAo, uv ).x * w;
          all += w;
        }
        gl_FragColor = vec4( sum / max( all, 1e-4 ), 0., 0., 1. );
      }`, { ...base(), tAo: { value: null }, uStep: { value: new THREE.Vector2() } });
    const h = { type: THREE.HalfFloatType, depthBuffer: false };
    this.c = new THREE.WebGLRenderTarget(4, 4, h);
    this.d = new THREE.WebGLRenderTarget(4, 4, h);
    this.mirror = mat(`${DEPTH}
      uniform sampler2D tColor; uniform mat4 uProj; uniform vec3 uUp; uniform vec2 uPix; uniform float uWet;
      void main() {
        gl_FragColor = vec4( 0. );
        if ( texture2D( tDepth, vUv ).x >= 1. ) return;
        vec3 p = at( vUv );
        float far = -p.z;
        if ( far > 140. ) return;
        vec3 x = at( vUv + vec2( uPix.x, 0. ) ) - p, y = at( vUv + vec2( 0., uPix.y ) ) - p, n = normalize( cross( x, y ) );
        float flatness = smoothstep( .93, .985, dot( n, uUp ) );
        if ( flatness <= 0. ) return;
        float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) );
        vec3 v = normalize( p ), r = normalize( reflect( v, uUp ) + uUp * ( noise - .5 ) * .05 );
        float t = .25 + noise * .3, last = 0.;
        for ( int i = 0; i < 22; i ++ ) {
          vec3 q = p + uUp * .04 + r * t;
          vec4 s = uProj * vec4( q, 1. );
          vec2 uv = s.xy / s.w * .5 + .5;
          if ( q.z > -.1 || uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. ) return;
          float gap = at( uv ).z - q.z;
          if ( gap > 0. && gap < .5 + t * .22 ) {
            for ( int j = 0; j < 4; j ++ ) {
              float m = ( last + t ) * .5;
              q = p + uUp * .04 + r * m; s = uProj * vec4( q, 1. ); uv = s.xy / s.w * .5 + .5;
              if ( at( uv ).z > q.z ) t = m; else last = m;
            }
            vec2 e = smoothstep( vec2( 0. ), vec2( .08 ), uv ) * smoothstep( vec2( 0. ), vec2( .08 ), 1. - uv );
            float f = .04 + .96 * pow( 1. - max( dot( -v, uUp ), 0. ), 4. );
            gl_FragColor = vec4( min( texture2D( tColor, uv ).rgb, vec3( 5. ) ) * e.x * e.y * f * flatness * uWet * smoothstep( 140., 70., far ), 1. );
            return;
          }
          last = t;
          t *= 1.34;
        }
      }`, { ...base(), tColor: { value: null }, uProj: { value: new THREE.Matrix4() }, uUp: { value: new THREE.Vector3() }, uPix: { value: new THREE.Vector2() }, uWet: { value: 0 } });
    // Nasser Boden zieht Spiegelbilder in die Höhe, kaum in die Breite
    this.smear = mat(`uniform sampler2D tIn; uniform vec2 uStep; varying vec2 vUv;
      void main() {
        vec3 s = vec3( 0. ); float all = 0.;
        for ( int i = -4; i <= 4; i ++ ) { float w = exp( -float( i * i ) / 9. ); s += texture2D( tIn, vUv + uStep * float( i ) ).rgb * w; all += w; }
        gl_FragColor = vec4( s / all, 1. );
      }`, { tIn: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.quad = new FullScreenQuad(this.shade);
  }
  get map() {
    return this.a.texture;
  }
  get wet() {
    return this.c.texture;
  }
  setSize(w, h) {
    for (const t of [this.a, this.b, this.c, this.d]) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }
  render(renderer, write, read) {
    const views = this.gfx.views, on = (this.on = views.length === 1 && !!read.depthTexture);
    this.damp = on ? views[0].scene.userData.wet || 0 : 0;
    if (!on) return;
    const cam = views[0].camera, { width: w, height: h } = this.a, clear = renderer.autoClear;
    renderer.autoClear = false;
    for (const m of [this.shade, this.blur, this.mirror]) {
      m.uniforms.tDepth.value = read.depthTexture;
      m.uniforms.uInv.value.copy(cam.projectionMatrixInverse);
    }
    this.shade.uniforms.uPix.value.set(1 / w, 1 / h);
    this.shade.uniforms.uFocal.value = cam.projectionMatrix.elements[5] / 2;
    const draw = (m, to) => {
      this.quad.material = m;
      renderer.setRenderTarget(to);
      this.quad.render(renderer);
    };
    draw(this.shade, this.a);
    this.blur.uniforms.tAo.value = this.a.texture;
    this.blur.uniforms.uStep.value.set(1 / w, 0);
    draw(this.blur, this.b);
    this.blur.uniforms.tAo.value = this.b.texture;
    this.blur.uniforms.uStep.value.set(0, 1 / h);
    draw(this.blur, this.a);
    if (this.damp > 0) {
      const u = this.mirror.uniforms, s = this.smear.uniforms;
      u.tColor.value = read.texture;
      u.uProj.value.copy(cam.projectionMatrix);
      u.uUp.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse);
      u.uPix.value.set(1 / w, 1 / h);
      u.uWet.value = this.damp;
      draw(this.mirror, this.c);
      s.tIn.value = this.c.texture;
      s.uStep.value.set(0, 1.6 / h);
      draw(this.smear, this.d);
      s.tIn.value = this.d.texture;
      s.uStep.value.set(0.7 / w, 0);
      draw(this.smear, this.c);
    }
    renderer.autoClear = clear;
  }
  dispose() {
    for (const t of [this.a, this.b, this.c, this.d, this.shade, this.blur, this.mirror, this.smear]) t.dispose();
    this.quad.dispose();
  }
}
