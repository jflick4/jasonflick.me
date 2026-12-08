// Enemy snipers on the rooftops around you.
//
// Same rule as everything else in the game: there is no geometry. A "nest" is a point on a
// roof line in the photo (lon, lat of the parapet edge) plus a range in metres. The sniper is
// one small quad on the sphere whose bottom edge sits exactly on that roof line; a shader
// slides the figure up and down behind the parapet ("rise"), so they pop up and duck like
// someone kneeling behind a wall. They are a fraction of a degree tall: you need the scope.
//
//   hidden   behind the parapet, waiting (shorter after you fire: your shots give you away)
//   rising   head and shoulders come up
//   scanning looking around. Hittable, no glint. This is your chance.
//   aiming   they found you: the scope glints (visible at any zoom), a warning on your rim,
//            a ticking that speeds up. Shoot them or they shoot you.
//   firing   muzzle flash; you lose seconds. Then they duck and move to another roof.
//   down     tranquilized, slumped over the parapet.
//
// Hit test: the ray's tangent-plane offset from the nest, in metres at the nest's range,
// against the visible part of the figure (head and shoulders above the parapet).
import * as THREE from 'three';
import { RADIUS, lonLatToDir } from './world.js';

const UP = new THREE.Vector3(0, 1, 0);
const FIG = { w: 0.9, h: 0.95 };    // metres: the drawn figure, shoulders to beanie, rifle beside

// Two poses drawn once on a canvas: scanning (rifle down, head turned) and aiming (stock at the
// cheek, the scope's objective lens pointing at you). Dusk light: dark clothes, a warm rim on
// the sunset side.
function poseTexture(aiming) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 136;
  const x = c.getContext('2d'), W = 128, H = 136;
  x.translate(0, 0);
  const body = '#202229', skin = '#5c463d', hat = '#17181c', rim = 'rgba(255,170,110,0.35)';
  // shoulders and upper arms
  x.fillStyle = body;
  x.beginPath(); x.moveTo(14, H); x.quadraticCurveTo(16, 84, 44, 78); x.lineTo(84, 78); x.quadraticCurveTo(112, 84, 114, H); x.fill();
  // neck + head
  x.fillStyle = skin; x.fillRect(56, 64, 16, 18);
  x.beginPath(); x.ellipse(64, 52, 14, 17, 0, 0, 7); x.fill();
  // beanie
  x.fillStyle = hat; x.beginPath(); x.ellipse(64, 42, 15, 12, 0, Math.PI, 0); x.fill(); x.fillRect(49, 40, 30, 7);
  if (aiming) {
    // rifle up: stock at the cheek, scope tube end-on (a dark ring with a lens), muzzle below it
    x.fillStyle = '#121317';
    x.fillRect(70, 52, 30, 12);                                    // receiver / cheek weld, foreshortened
    x.beginPath(); x.arc(86, 46, 9, 0, 7); x.fill();               // scope bell
    x.fillStyle = '#2a3a4e'; x.beginPath(); x.arc(86, 46, 5.5, 0, 7); x.fill();   // the lens (it glints)
    x.fillStyle = '#0c0c0f'; x.beginPath(); x.arc(86, 62, 3.4, 0, 7); x.fill();   // muzzle
    x.fillStyle = body; x.beginPath(); x.ellipse(96, 84, 14, 10, -0.5, 0, 7); x.fill(); // support arm
  } else {
    // rifle held across the chest, barrel up and to the left
    x.strokeStyle = '#121317'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.moveTo(96, 120); x.lineTo(30, 70); x.stroke();
    x.lineWidth = 9; x.beginPath(); x.moveTo(70, 100); x.lineTo(54, 88); x.stroke();          // scope
    // eye shadow / binocular-ish squint
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(54, 50, 20, 5);
  }
  // sunset rim light on the left edge of the silhouette
  x.globalCompositeOperation = 'source-atop';
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, rim); g.addColorStop(0.42, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function glintTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,240,215,0.9)'); g.addColorStop(0.4, 'rgba(255,200,150,0.18)'); g.addColorStop(1, 'rgba(255,190,140,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  // four-point star
  x.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[128, 3], [3, 128]]) {
    const s = x.createLinearGradient(64 - w / 2, 64 - h / 2, 64 + w / 2, 64 + h / 2);
    s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,255,255,0.9)'); s.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = s; x.fillRect(64 - w / 2, 64 - h / 2, w, h);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */`
uniform sampler2D uMap; uniform float uRise, uSlump, uDim; varying vec2 vUv;
void main(){
  // the figure slides up from behind the parapet: sample below the roof line = nothing
  vec2 st = vec2(vUv.x, vUv.y + (1.0 - uRise));
  // tranquilized: the head drops forward and to the side over the parapet
  st.x += uSlump * (vUv.y - 0.2) * 0.35; st.y += uSlump * 0.25;
  if (vUv.y < 0.0 || st.y > 1.0 || st.y < 0.0 || st.x < 0.0 || st.x > 1.0) discard;
  vec4 c = texture2D(uMap, st);
  if (c.a < 0.04) discard;
  gl_FragColor = vec4(c.rgb * uDim, c.a);
}`;

export class CounterSnipers {
  constructor(scene, nests, cfg, hooks) {
    this.scene = scene; this.cfg = cfg; this.hooks = hooks;
    this.group = new THREE.Group(); scene.add(this.group);
    this.tex = { scan: poseTexture(false), aim: poseTexture(true), glint: glintTexture() };
    this.nests = nests.map((n) => {
      const dir = lonLatToDir(n.lon, n.lat), right = new THREE.Vector3().crossVectors(dir, UP).normalize(), up = new THREE.Vector3().crossVectors(right, dir);
      return { ...n, dir, right, up, busy: false };
    });
    this.list = [];
    this.heat = 0;     // rises when you fire, cools off: snipers come up sooner and spot you faster
    this.reset();
  }

  // a fresh set of snipers in random nests, staggered so they don't all show at once
  reset() {
    for (const s of this.list) this.group.remove(s.mesh, s.glint);
    for (const n of this.nests) n.busy = false;
    this.list = []; this.heat = 0;
    const free = [...this.nests].sort(() => Math.random() - 0.5);
    for (let i = 0; i < Math.min(this.cfg.count, free.length); i++) {
      const s = { nest: null, state: 'hidden', t: 0, wait: this.cfg.grace + i * 22 + Math.random() * 12, rise: 0, slump: 0, warnT: 0, seen: false };
      s.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false,
        uniforms: { uMap: { value: this.tex.scan }, uRise: { value: 0 }, uSlump: { value: 0 }, uDim: { value: 1 } } });
      s.mesh = new THREE.Mesh(new THREE.BufferGeometry(), s.mat); s.mesh.renderOrder = 4; s.mesh.frustumCulled = false;
      s.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex.glint, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      s.glint.renderOrder = 12;
      this.group.add(s.mesh, s.glint);
      this.place(s, free[i]);
      this.list.push(s);
    }
  }

  // put a sniper on a nest: one quad, bottom edge on the roof line, sized for the range
  place(s, nest) {
    if (s.nest) s.nest.busy = false;
    s.nest = nest; nest.busy = true;
    const R = RADIUS * 0.99, sc = this.cfg.size;
    const aw = (FIG.w * sc) / nest.dist, ah = (FIG.h * sc) / nest.dist;   // radians
    const P = (x, y) => nest.dir.clone().addScaledVector(nest.right, x).addScaledVector(nest.up, y).normalize().multiplyScalar(R);
    const pts = [P(-aw / 2, 0), P(aw / 2, 0), P(aw / 2, ah), P(-aw / 2, ah)];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, p.y, p.z]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    s.mesh.geometry.dispose(); s.mesh.geometry = g;
    s.aw = aw; s.ah = ah;
    // the scope lens, in figure coordinates (from poseTexture): x 86/128, y 46/136 from the top
    s.lens = nest.dir.clone().addScaledVector(nest.right, aw * (86 / 128 - 0.5)).addScaledVector(nest.up, ah * (1 - 46 / 136)).normalize().multiplyScalar(RADIUS * 0.985);
  }

  relocate(s) {
    const free = this.nests.filter((n) => !n.busy);
    if (free.length) this.place(s, free[Math.floor(Math.random() * free.length)]);
  }

  // your own shots give your position away
  onPlayerShot() { this.heat = Math.min(1, this.heat + 0.22); }

  get active() { return this.list.filter((s) => s.state !== 'down'); }
  get downCount() { return this.list.filter((s) => s.state === 'down').length; }
  // the sniper currently aiming at you with the least time left, for HUD warnings
  get threat() {
    let best = null;
    for (const s of this.list) if (s.state === 'aiming' && (!best || s.t / s.dur > best.t / best.dur)) best = s;
    return best;
  }

  // ctx: { dt (already slowed by any slow motion), fovDeg, viewPx, playing }
  update(dt, ctx) {
    this.heat = Math.max(0, this.heat - dt * 0.035);
    const C = this.cfg;
    for (const s of this.list) {
      s.t += dt;
      switch (s.state) {
        case 'hidden':
          s.wait -= dt * (1 + this.heat * 1.5);
          if (s.wait <= 0 && ctx.playing) { s.state = 'rising'; s.t = 0; s.mat.uniforms.uMap.value = this.tex.scan; }
          break;
        case 'rising':
          s.rise = Math.min(1, s.t / 0.9);
          if (s.rise >= 1) { s.state = 'scanning'; s.t = 0; s.scanFor = 2.5 + Math.random() * 3.5; if (!s.seen) { s.seen = true; this.hooks.firstSeen?.(s); } }
          break;
        case 'scanning':
          if (s.t > s.scanFor) {
            const spot = Math.min(0.92, C.spot + this.heat * 0.55);
            if (ctx.playing && Math.random() < spot) { s.state = 'aiming'; s.t = 0; s.dur = C.windup * (0.85 + Math.random() * 0.3); s.mat.uniforms.uMap.value = this.tex.aim; s.warnT = 0; this.hooks.spotted?.(s); }
            else this.duck(s, 6 + Math.random() * 8);
          }
          break;
        case 'aiming':
          s.warnT -= dt;
          if (s.warnT <= 0) { const k = s.t / s.dur; this.hooks.tick?.(k); s.warnT = 0.55 - 0.4 * k; }
          if (s.t >= s.dur) { s.state = 'firing'; s.t = 0; if (ctx.playing) this.hooks.fired?.(s); }
          break;
        case 'firing':
          if (s.t > 0.6) this.duck(s, C.rest + Math.random() * 10, true);
          break;
        case 'ducking':
          s.rise = Math.max(0, (s.rise0 ?? 1) - s.t / 0.35);
          if (s.rise <= 0) { s.state = 'hidden'; s.t = 0; if (s.move) this.relocate(s); }
          break;
        case 'down':
          s.slump = Math.min(1, s.t / 1.4);
          s.rise = s.t < 6 ? 1 - 0.35 * s.slump : Math.max(0, 0.65 - (s.t - 6) / 2);   // slides down out of sight
          break;
      }
      s.mat.uniforms.uRise.value = s.rise; s.mat.uniforms.uSlump.value = s.slump;
      s.mesh.visible = s.rise > 0;
      // the glint: constant on-screen size (a light source, not a thing), pulsing as they settle
      let gl = 0;
      if (s.state === 'aiming') { const k = s.t / s.dur; gl = (0.35 + 0.65 * k) * (0.75 + 0.25 * Math.sin(s.t * (8 + 14 * k))); }
      if (s.state === 'firing') gl = Math.max(0, 1.6 - s.t * 4);
      if (s.state === 'scanning' && Math.random() < dt * 0.25) s.flicker = 0.25;   // an occasional stray glint
      if (s.flicker) { gl = Math.max(gl, s.flicker); s.flicker = Math.max(0, s.flicker - dt * 1.2); }
      s.glint.material.opacity = Math.min(1, gl);
      s.glint.visible = gl > 0.01;
      const px = (s.state === 'firing' ? 70 : 34) * (0.6 + 0.4 * Math.min(1, gl));
      s.glint.position.copy(s.lens);
      s.glint.scale.setScalar(RADIUS * Math.tan((px / ctx.viewPx) * ctx.fovDeg * Math.PI / 180));
    }
  }

  duck(s, wait, move = Math.random() < 0.5) {
    s.state = 'ducking'; s.t = 0; s.rise0 = s.rise; s.wait = wait; s.move = move; s.mat.uniforms.uMap.value = this.tex.scan;
  }

  // nearby misses make them duck and move: they heard it
  nearMiss(dir) {
    for (const s of this.active) {
      if (s.rise < 0.3) continue;
      if (dir.angleTo(s.nest.dir) < 0.035) this.duck(s, 8 + Math.random() * 6, true);
    }
  }

  // ray → which sniper (if any). Probes a few cm around the ray, like the people.
  test(dir) {
    for (const s of this.list) {
      if (s.state === 'down' || s.state === 'hidden' || s.rise < 0.3) continue;
      const n = s.nest, z = dir.dot(n.dir);
      if (z <= 0.9) continue;
      const x = dir.dot(n.right) / z, y = dir.dot(n.up) / z;
      const m = 0.05 / n.dist;                                          // 5 cm of forgiveness
      const shown = s.ah * s.rise;                                      // visible height above the roof line
      // head + shoulders silhouette: a narrow column for the head, wider band for shoulders
      const fy = y / s.ah, fx = x / s.aw;                               // figure coords (0..1 up, -0.5..0.5 across)
      if (y < -m || y > shown + m) continue;
      const lift = 1 - s.rise;                                          // figure has slid down by this much
      const py = fy + lift;                                             // position within the drawing
      const halfW = py > 0.47 ? 0.13 : 0.4;                             // head above the shoulders (y 78/136)
      if (Math.abs(fx - (s.state === 'aiming' ? 0.08 : 0)) < halfW + m / s.aw) return s;
    }
    return null;
  }

  // the range to a nest when you aim near it (the rangefinder ranges the roof)
  // (a box from just below the parapet up to ~3 degrees above it, so holding over for drop still ranges it)
  rangeAt(dir) {
    for (const n of this.nests) {
      const z = dir.dot(n.dir); if (z < 0.99) continue;
      const x = dir.dot(n.right) / z, y = dir.dot(n.up) / z;
      if (Math.abs(x) < 0.012 && y > -0.006 && y < 0.055) return n.dist;
    }
    return null;
  }

  knockDown(s) { s.state = 'down'; s.t = 0; s.slump = 0; s.glint.visible = false; s.mat.uniforms.uMap.value = this.tex.scan; }
}
