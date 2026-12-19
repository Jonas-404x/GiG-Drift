/* Renderer, Nachbearbeitung und Qualitätsstufen. Zeichnet 1–4 Ansichten in ein Bild. */
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { Pass } from "three/addons/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CornerShade } from "./ao.js";

class ViewsPass extends Pass {
  constructor(gfx) {
    super();
    this.gfx = gfx;
    this.needsSwap = false;
  }
  render(renderer, write, read) {
    this.gfx.drawViews(read, read.width, read.height);
  }
}

/* Der Schein um Lichter ist ohnehin weich: in halber Auflösung kostet er ein Viertel und sieht gleich aus.
   Er wird nicht ins Bild zurückgemalt, sondern erst im letzten Schritt dazugezählt. Sonst müsste die Grafikkarte
   das kantengeglättete Bild ein zweites Mal zusammenrechnen, und das war der teuerste Teil von allem. */
class SoftBloom extends UnrealBloomPass {
  constructor(...a) {
    super(...a);
    // Ein einzelner greller Glanzpunkt würde sonst als helles Quadrat aufleuchten
    const m = this.materialHighPassFilter;
    m.fragmentShader = m.fragmentShader.replace("texture2D( tDiffuse, vUv );", "min( texture2D( tDiffuse, vUv ), vec4( 5. ) );");
    const quad = this._fsQuad, draw = quad.render.bind(quad);
    quad.render = (r) => quad.material !== this.blendMaterial && draw(r);
  }
  get glow() {
    return this.renderTargetsHorizontal[0].texture;
  }
  setSize(w, h) {
    super.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }
}

export class Gfx {
  /* Kantenglättung lässt sich später nicht mehr umschalten. Nur wer schon in Potato startet, verzichtet darauf. */
  constructor(canvas, quality = "0") {
    this.canvas = canvas;
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "potato", stencil: true, powerPreference: "high-performance" }));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    this.views = [];
    this.scale = 1;
    this.opt = { res: 1, bloom: true, shadows: true };
    this.setQuality("auto");
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
  }
  guess() {
    const gl = this.renderer.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info"), n = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : "";
    this.gpu = n;
    if (/swiftshader|llvmpipe|basic render/i.test(n)) return 0;
    if (/mobile|mali|adreno|apple gpu|intel(?!.*arc)|radeon\(tm\) graphics|vega \d/i.test(n) || (navigator.hardwareConcurrency || 8) <= 4) return 1;
    return 2;
  }
  setQuality(q) {
    this.auto = q === "auto";
    this.auto0 ??= this.guess();
    // Potato: wie Niedrig, dazu das billigste Licht, halbe Auflösung und kurze Sicht
    const was = this.potato, next = this.auto ? this.auto0 : q === "potato" ? 0 : Number(q);
    this.potato = q === "potato";
    const rebuild = was !== this.potato || this.q !== next || this.bloomBuilt !== this.opt.bloom;
    this.q = next;
    this.scale = 1;
    this.capped = false;
    this.trial = this.sum = this.num = this.headroom = 0;
    this.renderer.shadowMap.enabled = this.q > 0 && this.opt.shadows;
    if (rebuild) this.build(); else this.resize();
  }
  build() {
    this.bloomBuilt = this.opt.bloom;
    for (const pass of this.composer?.passes || []) pass.dispose?.();
    this.composer?.dispose();
    this.composer = null;
    if (this.q > 0) {
      const deep = this.q > 1, t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: deep ? 4 : 2, stencilBuffer: true, resolveDepthBuffer: deep, resolveStencilBuffer: false });
      // Nur auf Hoch: die Tiefe wird zum Bild, daraus entstehen die Schatten in den Ecken
      if (deep) {
        t.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type);
        t.depthTexture.format = THREE.DepthStencilFormat;
      }
      this.composer = new EffectComposer(this.renderer, t);
      this.composer.addPass(new ViewsPass(this));
      const corner = (this.corner = deep ? new CornerShade(this) : null);
      if (corner) this.composer.addPass(corner);
      const out = (this.out = new OutputPass()), bloom = this.opt.bloom && new SoftBloom(new THREE.Vector2(4, 4), 0.3, 0.5, 1.25);
      if (bloom) {
        this.composer.addPass(bloom);
        out.uniforms.tBloom = { get value() { return bloom.glow; } };
        out.material.fragmentShader = out.material.fragmentShader.replace("varying vec2 vUv;", "uniform sampler2D tBloom;\n varying vec2 vUv;").replace("texture2D( tDiffuse, vUv );", "texture2D( tDiffuse, vUv ) + vec4( texture2D( tBloom, vUv ).rgb, 0. );");
      }
      /* Farbstimmung wie auf Film: etwas mehr Kontrast und Farbe, kühle Schatten, warme Lichter, dunklere Ecken.
         Ein Hauch Rauschen verhindert Streifen im Himmel. */
      out.uniforms.uEdge = { value: 0 };
      if (corner) {
        out.uniforms.tAo = { get value() { return corner.map; } };
        out.uniforms.tWet = { get value() { return corner.wet; } };
        out.uniforms.uWet = { get value() { return corner.damp ? 1 : 0; } };
        out.uniforms.uAo = { get value() { return corner.on ? 1 : 0; } };
        // Was selbst leuchtet oder grell glänzt, wird nicht abgedunkelt
        out.material.fragmentShader = out.material.fragmentShader.replace("varying vec2 vUv;", "uniform sampler2D tAo, tWet;\n uniform float uAo, uWet;\n varying vec2 vUv;").replace("gl_FragColor = texture2D( tDiffuse, vUv )", `vec4 raw = texture2D( tDiffuse, vUv );
          float dark = mix( 1., texture2D( tAo, vUv ).x, uAo * ( 1. - smoothstep( .9, 2.2, max( raw.r, max( raw.g, raw.b ) ) ) ) );
          raw.rgb *= mix( vec3( dark ), vec3( 1. ), vec3( .1, .12, .18 ) );
          if ( uWet > 0. ) raw.rgb += texture2D( tWet, vUv ).rgb;
          gl_FragColor = raw`);
      }
      const fs = out.material.fragmentShader, end = fs.lastIndexOf("}");
      out.material.fragmentShader = fs.slice(0, end).replace("varying vec2 vUv;", "uniform float uEdge;\n varying vec2 vUv;") + `
        vec3 g = gl_FragColor.rgb;
        float y = dot( g, vec3( .2126, .7152, .0722 ) );
        g = mix( vec3( y ), g, 1.1 );
        g = mix( g, g * g * ( 3. - 2. * g ), .24 );
        g += vec3( .022, .004, -.02 ) * ( y - .38 );
        vec2 e = vUv - .5;
        g *= 1. - uEdge * smoothstep( .1, .56, dot( e, e ) );
        g += ( fract( sin( dot( gl_FragCoord.xy, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - .5 ) / 255.;
        gl_FragColor.rgb = clamp( g, 0., 1. );
      }`;
      this.composer.addPass(out);
    }
    this.resize(true);
  }
  resize(force = false) {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, ratio = Math.min(devicePixelRatio || 1, this.potato ? 0.55 : [0.8, 1.5, 2][this.q]) * this.scale * this.opt.res;
    if (!force && this.w === w && this.h === h && this.ratio === ratio) return;
    this.w = w;
    this.h = h;
    this.ratio = ratio;
    if (this.renderer.getPixelRatio() !== ratio) this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer?.setPixelRatio(ratio);
    this.composer?.setSize(w, h);
  }
  /* view = { scene, camera, rect:[x,y,w,h] von 0…1 (y von oben), before() } */
  drawViews(target, W, H) {
    const r = this.renderer, many = this.views.length > 1;
    r.autoClear = false;
    if (target) {
      target.scissorTest = false;
      target.viewport.set(0, 0, W, H);
    } else {
      r.setScissorTest(false);
      r.setViewport(0, 0, W, H);
    }
    r.setRenderTarget(target);
    r.setClearColor(0x0b0708, 1);
    r.clear();
    for (const v of this.views) {
      const [x, y, w, h] = v.rect, X = Math.round(x * W), Y = Math.round((1 - y - h) * H), ww = Math.round(w * W), hh = Math.round(h * H), a = ww / hh;
      if (target) {
        target.viewport.set(X, Y, ww, hh);
        target.scissor.set(X, Y, ww, hh);
        target.scissorTest = many;
        r.setRenderTarget(target);
      } else {
        r.setViewport(X, Y, ww, hh);
        r.setScissor(X, Y, ww, hh);
        r.setScissorTest(many);
      }
      if (Math.abs(v.camera.aspect - a) > 1e-4) {
        v.camera.aspect = a;
        v.camera.updateProjectionMatrix();
      }
      v.before?.();
      r.render(v.scene, v.camera);
    }
    if (target) {
      target.scissorTest = false;
      target.viewport.set(0, 0, W, H);
    } else {
      r.setScissorTest(false);
      r.setViewport(0, 0, W, H);
    }
    r.autoClear = true;
  }
  render(dt) {
    this.renderer.info.reset();
    if (!this.views.length) return;
    if (this.composer) {
      this.out.uniforms.uEdge.value = this.views.length > 1 ? 0 : 0.42;
      this.composer.render(dt);
    }
    else this.drawViews(null, this.w, this.h);
  }
  /* Automatik: senkt bei niedriger Bildrate die Auflösung. Bringt das nichts (etwa weil der Browser
     selbst auf 30 Bilder begrenzt), geht es zurück auf die volle Auflösung. */
  adapt(dt) {
    // Die Auflösung einer ausgelasteten Szene nie in die nächste übernehmen.
    const view = this.views[0];
    if (this.activeScene !== view?.scene) {
      this.activeScene = view?.scene;
      this.trial = this.sum = this.num = this.headroom = 0;
      this.capped = false;
      this.hold = 1.5;
      if (this.scale !== 1) {
        this.scale = 1;
        this.resize();
      }
    }
    // Ladepausen zählen nicht als langsame Bilder
    if (dt > 0.09 || !this.views.length) this.hold = 1.5;
    if ((this.hold = (this.hold || 0) - dt) > 0 || !this.auto || document.hidden) return (this.sum = this.num = 0);
    this.sum += dt;
    this.num++;
    if (this.sum < 1.5) return;
    const avg = this.sum / this.num, before = this.trial;
    this.sum = this.num = 0;
    this.trial = 0;
    if (before && avg > before * 0.93) {
      this.capped = true;
      this.scale = this.from;
      return this.resize();
    }
    // Bei stabiler Bildrate in kleinen Schritten zur gewählten Auflösung zurück.
    this.headroom = avg < 1 / 57 ? (this.headroom || 0) + 1 : 0;
    if (this.headroom >= 3 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.08);
      this.headroom = 0;
      this.hold = 0.6;
      this.capped = false;
      return this.resize();
    }
    const floor = view?.minScale ?? (this.q > 0 ? 0.85 : 0.5);
    if (avg > 1 / 46 && this.scale > floor && !this.capped) {
      if (!before) this.from = this.scale;
      this.trial = avg;
      this.scale = Math.max(floor, this.scale - 0.16);
      this.hold = 0.3;
      this.resize();
    }
  }
}
