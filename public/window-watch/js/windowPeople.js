// People who live BEHIND the photograph's windows.
//
// The photo has no people in it. What we know (metadata) is where each window is: four corner
// directions on the sphere, found by tools/find_windows.py, plus which windows sit next to each
// other on the same floor ("chains"). Everything else is 2D compositing on those quads:
//
//   window quad   A = homography taking the unit square (s,t) to the window's four corners
//                 (the same projective maths as the zoom layers). Ainv takes a ray back to (s,t).
//   room light    the photo's own pixels under the window, brightened and warmed when the room's
//                 lights are on (a ceiling gradient), so the glass, blinds and frames stay the photo's.
//   person        a cut-out sprite placed in window coordinates. People stand ~0.4 m behind the
//                 glass, so seen from above they sit a little high and the sill hides their legs.
//                 They walk along their floor: between windows they are behind the wall, so the
//                 2D quads alone make the building feel solid.
//   glass         the person is tinted and the photo's reflection is added back on top.
//   hits          ray → Ainv → (s,t) → sprite pixel → alpha. Darts are resolved when they land,
//                 so a walking target has to be led.
import * as THREE from 'three';
import { RADIUS, lonLatToDir, dirToLonLat } from './world.js';
import { homographyFromCorners } from './photoWorld.js';

const vert = /* glsl */`
varying vec2 vST; varying vec3 vDir;
void main(){ vST = uv; vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const common = /* glsl */`
uniform sampler2D uPano; varying vec2 vST; varying vec3 vDir;
vec3 photo(){
  float lon = atan(vDir.z, vDir.x); float lat = asin(clamp(vDir.y, -1.0, 1.0));
  vec2 uv = vec2(fract(lon / 6.2831853), lat / 3.1415927 + 0.5);
  return texture2D(uPano, uv).rgb;
}
uniform float uFacade, uMask;
// glass = pixels clearly darker than the concrete around this window: frames, mullions and
// reveals in the photo stay in front of anything we draw "inside"
float frameMask(vec3 P){
  vec2 e = min(vST, 1.0 - vST); float q = smoothstep(0.0, 0.04, min(e.x, e.y));
  float l = dot(P, vec3(0.2126, 0.7152, 0.0722));
  return q * mix(1.0, smoothstep(uFacade * 1.05, uFacade * 0.78, l), uMask);
}`;

const roomFrag = /* glsl */`
uniform float uLight; uniform vec3 uWarm;
${common}
void main(){
  vec3 P = photo();
  float t = vST.y;                                    // 0 at the window head, 1 at the sill
  // a lit office seen from below the ceiling line at dusk: bright ceiling panels near the window
  // head falling off into the room, warm walls, the photo's own texture (blinds, mullions) kept
  float ceilG = pow(1.0 - t, 3.0);
  float panels = smoothstep(0.75, 1.0, sin(vST.x * 9.0 + 1.3) * 0.5 + 0.5) * smoothstep(0.32, 0.05, t);
  float detail = clamp(dot(P, vec3(0.333)) / (uFacade * 0.35), 0.55, 1.6);
  vec3 room = uWarm * (0.015 + 0.16 * ceilG + 0.35 * panels) * detail;
  vec3 lit = mix(P, room + P * 0.6, uLight);
  gl_FragColor = vec4(lit, frameMask(P) * min(1.0, uLight * 1.5));
  #include <colorspace_fragment>
}`;

const personFrag = /* glsl */`
uniform sampler2D uSprite; uniform vec4 uBox; uniform float uLight, uFade, uTilt, uFlash;
${common}
void main(){
  // uBox = (left s, top t, width s, height t) of the sprite in this window
  vec2 q = vec2((vST.x - uBox.x) / uBox.z, (vST.y - uBox.y) / uBox.w);
  vec2 pv = vec2(0.5, 1.0); vec2 d = q - pv; float s = sin(uTilt), c = cos(uTilt);
  q = pv + vec2(c*d.x - s*d.y, s*d.x + c*d.y);
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) discard;
  vec4 sp = texture2D(uSprite, vec2(q.x, 1.0 - q.y));
  if (sp.a < 0.02) discard;
  vec3 P = photo();
  float gm = frameMask(P); if (gm < 0.01) discard;
  vec3 col = sp.rgb * mix(0.28, 1.0, uLight) * vec3(0.86, 0.9, 0.95);   // lit by the room, seen through glass
  col += P * 0.22;                                                        // the glass reflection stays
  col = mix(col, vec3(1.0, 0.95, 0.85), uFlash);
  gl_FragColor = vec4(col, sp.a * gm * uFade);
  #include <colorspace_fragment>
}`;

const M2 = { winW: 1.2, winH: 1.8, sprW: 0.56, sprH: 1.12, headFromTop: 0.1 };

function quadGeometry(A, radius, seg = 4) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
    const s = i / seg, t = j / seg;
    const d = new THREE.Vector3(s, t, 1).applyMatrix3(A).normalize().multiplyScalar(radius);
    pos.push(d.x, d.y, d.z); uv.push(s, t);
  }
  for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, e = c + 1;
    idx.push(a, c, b, b, c, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function angle(a, b) { return lonLatToDir(...a).angleTo(lonLatToDir(...b)); }

export class WindowPeople {
  constructor(scene, mission, world, sprites) {
    this.scene = scene; this.world = world; this.mission = mission;
    this.group = new THREE.Group(); scene.add(this.group);
    const pano = world.sources[0].tex;
    const { windows, chains } = mission.windows;
    const rnd = mulberry(mission.seed ?? 11);
    this.rnd = rnd;

    // ---- windows: homography, size, range from apparent size, room-light mesh
    const pre = windows.map((w) => {
      const dirs = w.c.map(([lo, la]) => lonLatToDir(lo, la));
      const A = homographyFromCorners(1, 1, dirs);
      const Ainv = A.clone().invert();
      // Range from apparent size. Every glass opening here is about 1.8 m tall; the facade is
      // vertical and we look down at it, so its height shows foreshortened by cos(lat).
      const angW = (angle(w.c[0], w.c[1]) + angle(w.c[3], w.c[2])) / 2;
      const angH = (angle(w.c[0], w.c[3]) + angle(w.c[1], w.c[2])) / 2;
      const latc = w.c.reduce((a, q) => a + q[1], 0) / 4 * Math.PI / 180;
      const dist0 = (M2.winH * Math.cos(latc)) / angH;
      return { w, A, Ainv, angW, angH, latc, dist0 };
    });
    // One range per building (median over its windows): a single mis-measured window can't
    // put one person 300 m away and their neighbour at 60 m.
    const byB = {};
    pre.forEach((q) => (byB[q.w.b ?? 'x'] ??= []).push(q.dist0));
    const medB = Object.fromEntries(Object.entries(byB).map(([b, v]) => [b, v.sort((x, y) => x - y)[v.length >> 1]]));
    this.win = pre.map((q, i) => {
      const { w, A, Ainv, angW, angH, latc } = q;
      const dist = medB[w.b ?? 'x'];
      const wM = angW * dist, hM = angH * dist / Math.cos(latc);           // real size of this opening
      const cdir = new THREE.Vector3(0.5, 0.5, 1).applyMatrix3(A).normalize();
      const { lon, lat } = dirToLonLat(cdir);
      const fac = facadeLum(world, A), glass = facadeLum(world, A, true);
      const useMask = glass < fac * 0.7 ? 1 : 0;   // a window already lit in the photo has no dark glass to key on
      const mat = new THREE.ShaderMaterial({
        uniforms: { uPano: { value: pano }, uFacade: { value: fac }, uMask: { value: useMask }, uLight: { value: 0 }, uWarm: { value: new THREE.Color(1.0, 0.8, 0.55) } },
        vertexShader: vert, fragmentShader: roomFrag, transparent: true, depthWrite: false, depthTest: false,
      });
      const mesh = new THREE.Mesh(quadGeometry(A, RADIUS * 0.993), mat);
      mesh.renderOrder = 5; this.group.add(mesh);
      return { i, A, Ainv, dist, wM, hM, lon, lat, mat, mesh, fac, useMask, light: 0, lightTarget: rnd() < 0.22 ? 1 : 0, chain: -1, k: 0 };
    });
    this.chains = chains.map((ch, ci) => {
      ch.forEach((wi, k) => { this.win[wi].chain = ci; this.win[wi].k = k; });
      // pitch = window spacing ÷ window width, measured on the photo
      let p = 0, n = 0;
      for (let k = 1; k < ch.length; k++) {
        const a = this.win[ch[k - 1]], b = this.win[ch[k]];
        const sep = lonLatToDir(a.lon, a.lat).angleTo(lonLatToDir(b.lon, b.lat));
        p += (sep * (a.dist + b.dist) / 2) / ((a.wM + b.wM) / 2); n++;
      }
      return { ws: ch, pitch: n ? p / n : 1.7, used: [] };
    });
    world.rangeHints = this.win.map((w) => ({ u0: w.lon / 360, u1: w.lon / 360, v0: w.lat / 180 + 0.5, v1: w.lat / 180 + 0.5, dist: w.dist }));

    // ---- people
    const want = mission.target, crowd = mission.crowd;
    const reds = sprites.filter((s) => s.jacket === want.jacket), others = sprites.filter((s) => s.jacket !== want.jacket);
    const slots = [];                                  // chains with room, longest first
    this.chains.forEach((c, ci) => { for (let k = 0; k < Math.max(1, Math.floor(c.ws.length / 3)); k++) slots.push(ci); });
    shuffle(slots, rnd);
    this.list = [];
    const n = Math.min(slots.length, crowd.targets + crowd.decoys);
    for (let i = 0; i < n; i++) {
      const isTarget = i < crowd.targets;
      const sp = isTarget ? reds[i % reds.length] : others[i % others.length];
      const ci = slots[i], c = this.chains[ci];
      let k = Math.floor(rnd() * c.ws.length), tries = 0;
      while (c.used.some((u) => Math.abs(u - k) < 2) && tries++ < 20) k = Math.floor(rnd() * c.ws.length);
      c.used.push(k);
      const p = { def: { jacket: sp.jacket, lon: 0, lat: 0, dist: 0 }, isTarget, sprite: sp, chain: ci, pos: k, goal: k,
        wait: 2 + rnd() * 10, away: 0, fade: 1, state: 'idle', t0: 0, seed: rnd() * 100, meshes: [] };
      for (const [kk, wi] of c.ws.entries()) {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uPano: { value: pano }, uFacade: { value: this.win[wi].fac }, uMask: { value: this.win[wi].useMask }, uSprite: { value: sp.tex }, uBox: { value: new THREE.Vector4() }, uLight: { value: 1 }, uFade: { value: 1 }, uTilt: { value: 0 }, uFlash: { value: 0 } },
          vertexShader: vert, fragmentShader: personFrag, transparent: true, depthWrite: false, depthTest: false,
        });
        const mesh = new THREE.Mesh(quadGeometry(this.win[wi].A, RADIUS * 0.992), mat);
        mesh.renderOrder = 6; mesh.visible = false; this.group.add(mesh);
        p.meshes.push({ k: kk, wi, mesh, mat });
      }
      this.list.push(p);
    }
    this.targetsTotal = this.list.filter((p) => p.isTarget).length;
    this.update(0, 0);
  }

  // where the sprite sits in window kk's (s,t) square, for a person at chain position pos
  box(p, kk) {
    const c = this.chains[p.chain], win = this.win[c.ws[kk]], w = M2.sprW / win.wM, h = M2.sprH / win.hM;
    const look = Math.max(0, -win.lat) * Math.PI / 180;   // looking down at the window
    const lift = (0.4 * Math.tan(look)) / win.hM;          // 0.4 m behind the glass
    // head 0.92 m above the sill (the bottom edge of the glass)
    const headT = 1 - 0.92 / win.hM - lift + Math.sin(p.seed + this.time * 0.7) * 0.006;
    const sc = 0.5 + (p.pos - kk) * c.pitch + Math.sin(p.seed * 3 + this.time * 0.45) * 0.03;
    return [sc - w / 2, headT - M2.headFromTop * h, w, h];
  }

  reset() {
    for (const p of this.list) { p.state = 'idle'; p.fade = 1; p.away = 0; for (const m of p.meshes) { m.mat.uniforms.uTilt.value = 0; m.mat.uniforms.uFlash.value = 0; } }
  }

  update(t, dt = 0) {
    this.time = t;
    // people: stand, wander along the floor, sometimes step back out of sight
    for (const p of this.list) {
      const c = this.chains[p.chain];
      if (p.state === 'idle') {
        if (p.away > 0) { p.away -= dt; p.fade = Math.max(0, p.fade - dt * 1.5); if (p.away <= 0) p.wait = 3 + this.rnd() * 8; }
        else {
          p.fade = Math.min(1, p.fade + dt * 1.5);
          if (Math.abs(p.goal - p.pos) > 1e-3) {
            const wm = this.win[c.ws[Math.round(p.pos)]].wM * c.pitch;           // metres per window step
            const v = (1.1 / wm) * Math.sign(p.goal - p.pos) * dt;
            p.pos = Math.abs(p.goal - p.pos) < Math.abs(v) ? p.goal : p.pos + v;
          } else if ((p.wait -= dt) <= 0) {
            const r = this.rnd();
            if (r < 0.2) p.away = 3 + this.rnd() * 6;
            else {
              const others = this.list.filter((o) => o !== p && o.chain === p.chain).map((o) => o.goal);
              let g = Math.round(p.pos + (this.rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(this.rnd() * 3)));
              g = Math.max(0, Math.min(c.ws.length - 1, g));
              if (!others.some((o) => Math.abs(o - g) < 1.5)) p.goal = g;
              p.wait = 4 + this.rnd() * 9;
            }
          }
        }
      }
      if (p.state === 'falling') {
        const k = t - p.t0;
        for (const m of p.meshes) { m.mat.uniforms.uFlash.value = Math.max(0, 0.6 - k * 4); m.mat.uniforms.uTilt.value = Math.min(0.5, k * 1.4) * (p.seed % 2 > 1 ? 1 : -1); }
        p.drop = Math.max(0, k - 0.25) ** 2 * 1.6;
        if (k > 1.6) p.state = 'down';
      }
      // nearest window: spotter bearing, range, and the room's light follows them in
      const kk = Math.max(0, Math.min(c.ws.length - 1, Math.round(p.pos))), w = this.win[c.ws[kk]];
      Object.assign(p.def, { lon: w.lon, lat: w.lat, dist: Math.round(w.dist) });
      if (p.state !== 'down' && p.fade > 0.5) w.lightTarget = 1;
      for (const m of p.meshes) {
        const b = this.box(p, m.k);
        const on = p.state !== 'down' && p.fade > 0.01 && b[0] < 1 && b[0] + b[2] > 0;
        m.mesh.visible = on;
        if (!on) continue;
        if (p.drop) b[1] += p.drop;
        m.mat.uniforms.uBox.value.set(...b);
        m.mat.uniforms.uFade.value = p.fade;
        m.mat.uniforms.uLight.value = this.win[m.wi].light;
      }
    }
    for (const w of this.win) {                       // lights switch on quickly, fade off slowly
      w.light += (w.lightTarget - w.light) * Math.min(1, dt * (w.lightTarget > w.light ? 6 : 0.8));
      w.mat.uniforms.uLight.value = w.light;
      w.mesh.visible = w.light > 0.005;           // dark rooms cost nothing to draw
    }
  }

  alphaAt(p, m, dir) {
    const v = dir.clone().applyMatrix3(this.win[m.wi].Ainv);
    const s = v.x / v.z, t = v.y / v.z;
    if (v.z <= 0 || s < 0 || s > 1 || t < 0 || t > 1) return 0;
    const [x0, y0, w, h] = this.box(p, m.k);
    const qx = (s - x0) / w, qy = (t - y0) / h;
    if (qx < 0 || qx >= 1 || qy < 0 || qy >= 1) return 0;
    const A = p.sprite.alpha, W = p.sprite.w;
    return A[Math.floor(qy * p.sprite.h) * W + Math.floor(qx * W)] / 255 * p.fade;
  }

  shoot(dir) {
    for (const p of this.list) {
      if (p.state !== 'idle' || p.fade < 0.3) continue;
      for (const m of p.meshes) {
        if (!m.mesh.visible) continue;
        const r = 0.03 / this.win[m.wi].dist, e1 = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), e2 = new THREE.Vector3().crossVectors(dir, e1);
        const probes = [dir, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => dir.clone().addScaledVector(e1, a * r).addScaledVector(e2, b * r).normalize())];
        if (probes.some((d) => this.alphaAt(p, m, d) > 0.35)) return { person: p, point: dir.clone().multiplyScalar(RADIUS * 0.98) };
      }
    }
    return null;
  }

  knockDown(p, t) { p.state = 'falling'; p.t0 = t; p.drop = 0; }
}

// sprites: [{file, jacket}] → loaded textures + alpha arrays for hit tests
export async function loadSprites(base, list) {
  return Promise.all(list.map((s) => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, img.width, img.height).data, alpha = new Uint8Array(img.width * img.height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = d[i * 4 + 3];
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
      res({ ...s, tex, alpha, w: img.width, h: img.height });
    };
    img.onerror = () => rej(new Error('Could not load ' + base + s.file));
    img.src = base + s.file;
  })));
}

// median linear luminance of the concrete in a ring just outside the window quad
function facadeLum(world, A, inside = false) {
  const S = world.sources[0], v = [];
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2, rr = inside ? 0.3 * ((k % 3) + 1) / 3 : 0.72, s = 0.5 + rr * Math.cos(a), t = 0.5 + rr * 0.95 * Math.sin(a);
    const d = new THREE.Vector3(s, t, 1).applyMatrix3(A).normalize();
    const uv = world.dirToUv(d), q = world.uvToPx(uv.u, uv.v, S);
    const px = S.ctx.getImageData(Math.floor(q.x), Math.floor(q.y), 1, 1).data;
    v.push(0.2126 * lin(px[0]) + 0.7152 * lin(px[1]) + 0.0722 * lin(px[2]));
  }
  v.sort((a, b) => a - b);
  return v[v.length >> 1];
}

function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
