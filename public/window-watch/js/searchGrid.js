// The search grid: Bayesian search theory painted on the sphere.
//
// Targets can only be in windows, and the windows are known (metadata), so the search space is
// not "the whole panorama" but the set of cells that contain windows. The grid is a quadtree on
// (lon, lat). Each live cell carries the log-odds that it holds at least one untagged target:
//
//   prior        P = 1 − (1 − n/W)^K           n windows in the cell, W in total, K targets left
//   your search  log-odds −= effort/τ          an unsuccessful look lowers the odds (Koopman's
//                                              exponential detection law: P' = P(1−pd)/(1−P·pd))
//   intel sweep  log-odds ± ln(q/(1−q))         a noisy sensor reading, right with probability q;
//                                              q improves as the clock runs
//   refinement   λ_child = λ_parent · n_child/n_parent   (λ = −ln(1−P), Poisson split)
//
// Every 35 s a sweep runs around the horizon. The first sweeps also split the hot cells into
// four, so the border of the "still possible" region gets finer and finer (a fractal-looking
// front) while cold cells stay coarse. Nothing is ever locked: you can look and shoot anywhere,
// the grid only says where the odds are. Readings are noisy, so a cell can be wrong for a sweep.
import * as THREE from 'three';
import { RADIUS } from './world.js';

const COLS = 12, ROWS = 4, LMAX = 3, F = 1 << LMAX;     // 12×4 base cells, 3 levels of split
const FX = COLS * F, FY = ROWS * F;                       // finest raster: 96 × 32
const logit = (p) => Math.log(p / (1 - p)), sig = (x) => 1 / (1 + Math.exp(-x));

const vert = /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */`
uniform sampler2D uCur, uPrev; uniform float uOn, uSweep, uSweepLon, uLat0, uLat1, uDegPx, uFade, uTime;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float lon = degrees(atan(d.z, d.x)); if (lon < 0.0) lon += 360.0;
  float lat = degrees(asin(clamp(d.y, -1.0, 1.0)));
  float a = uOn * uFade;
  if (a < 0.003) discard;
  // the sweep front: cells behind it show the new reading
  float behind = mod(lon - uSweepLon + 360.0, 360.0) / 360.0;
  float band = abs(behind - uSweep) * 360.0;
  if (lat < uLat0 || lat > uLat1) {          // above and below the band of windows: nobody can be there
    gl_FragColor = vec4(0.0, 0.01, 0.03, 0.34 * a); return; }
  vec2 tc = vec2(lon / 360.0, (lat - uLat0) / (uLat1 - uLat0));
  vec4 c = behind < uSweep ? texture2D(uCur, tc) : texture2D(uPrev, tc);
  float P = c.r, alive = c.g, L = floor(c.b * 255.0 / 64.0 + 0.5);
  vec2 cell = vec2(360.0 / ${COLS}.0, (uLat1 - uLat0) / ${ROWS}.0) / exp2(L);
  vec2 f = fract(vec2(lon, lat - uLat0) / cell);
  vec2 e = min(f, 1.0 - f) * cell; e.x *= cos(radians(lat));
  float dpx = min(e.x, e.y) / uDegPx;                       // distance to the cell edge in screen pixels
  float line = 1.0 - smoothstep(0.6, 1.6, dpx);
  float node = 1.0 - smoothstep(1.5, 3.0, length(e) / uDegPx);
  float hot = smoothstep(0.1, 0.6, P);
  vec4 col;
  if (alive < 0.5) col = vec4(0.0, 0.01, 0.03, 0.34);                         // no windows: ruled out from the start
  else {
    float cold = 1.0 - smoothstep(0.06, 0.16, P);
    col = vec4(0.0, 0.01, 0.03, 0.30 * cold);                                  // searched out / intel says empty: dimmed
    vec3 heat = mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.25, 0.2), hot);
    col = mix(col, vec4(heat, 0.07 + 0.08 * hot * (0.8 + 0.2 * sin(uTime * 2.0))), (1.0 - cold) * 0.9);
    vec3 lc = mix(vec3(0.45, 0.85, 1.0), vec3(1.0, 0.8, 0.45), hot);
    col = mix(col, vec4(lc, mix(0.16, 0.75, 1.0 - cold)), max(line, node) * (1.0 - 0.6 * cold));
  }
  // the sweep line itself
  float sw = (1.0 - smoothstep(0.0, 3.0 * uDegPx + 0.25, band)) * step(0.001, uSweep) * step(uSweep, 0.999);
  col = mix(col, vec4(0.6, 0.95, 1.0, 0.8), sw);
  gl_FragColor = vec4(col.rgb, col.a * a);
  #include <colorspace_fragment>
}`;

export class SearchGrid {
  constructor(scene, people, { start = 20, every = 35, refines = 3, hooks = {} } = {}) {
    this.people = people; this.hooks = hooks;
    this.enabled = !location.hash.includes('nogrid');
    this.cfg = { start, every, refines };
    const ws = people.win;
    let lo = 90, hi = -90;
    for (const w of ws) { lo = Math.min(lo, w.lat); hi = Math.max(hi, w.lat); }
    this.lat0 = Math.floor(lo - 2); this.lat1 = Math.ceil(hi + 2);
    // windows per finest cell
    this.cnt = new Uint16Array(FX * FY);
    this.winCell = ws.map((w) => { const f = this.fIndex(w.lon, w.lat); this.cnt[f]++; return f; });
    this.Wtot = ws.length;
    this.tex = [0, 1].map(() => { const t = new THREE.DataTexture(new Uint8Array(FX * FY * 4), FX, FY); t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; });
    this.u = { uCur: { value: this.tex[0] }, uPrev: { value: this.tex[1] }, uOn: { value: 0 }, uSweep: { value: 1 }, uSweepLon: { value: 0 },
      uLat0: { value: this.lat0 }, uLat1: { value: this.lat1 }, uDegPx: { value: 0.06 }, uFade: { value: 1 }, uTime: { value: 0 } };
    const geo = new THREE.SphereGeometry(RADIUS * 0.996, 96, 48); geo.scale(-1, 1, 1);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false }));
    this.mesh.renderOrder = -0.5;                    // over the photo and its zoom layers, under rooms and people
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.hidden = false;
    this.reset();
  }

  fIndex(lon, lat) {
    const fx = Math.min(FX - 1, Math.max(0, Math.floor((((lon % 360) + 360) % 360) / 360 * FX)));
    const fy = Math.min(FY - 1, Math.max(0, Math.floor((lat - this.lat0) / (this.lat1 - this.lat0) * FY)));
    return fy * FX + fx;
  }
  // finest-cell range of a cell (level L, ix, iy)
  span(c) { const s = F >> c.L; return { x0: c.ix * s, y0: c.iy * s, s }; }
  count(c) { const { x0, y0, s } = this.span(c); let n = 0; for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) n += this.cnt[y * FX + x]; return n; }
  live() { return this.people.list.filter((p) => p.isTarget && p.state === 'idle'); }
  // does this cell really hold an untagged target right now?
  truth(c) {
    const { x0, y0, s } = this.span(c);
    return this.live().some((p) => { const f = this.fIndex(p.def.lon, p.def.lat), x = f % FX, y = (f / FX) | 0; return x >= x0 && x < x0 + s && y >= y0 && y < y0 + s; });
  }

  reset() {
    this.t = 0; this.on = false; this.sweeps = 0; this.nextAt = this.cfg.start; this.sweepT = 1;
    const K = Math.max(1, this.people.targetsTotal ?? 12);
    this.cells = [];
    for (let iy = 0; iy < ROWS; iy++) for (let ix = 0; ix < COLS; ix++) {
      const c = { L: 0, ix, iy }; c.n = this.count(c);
      if (!c.n) continue;
      c.lo = logit(Math.min(0.995, 1 - Math.pow(1 - c.n / this.Wtot, K)));
      this.cells.push(c);
    }
    this.u.uOn.value = 0; this.u.uSweep.value = 1; this.mesh.visible = false;
    this.paint(0); this.paint(1);
  }

  // split hot cells into four; cold ones stay coarse
  refine() {
    const out = [];
    for (const c of this.cells) {
      const P = sig(c.lo);
      if (c.L >= LMAX || P < 0.12) { out.push(c); continue; }
      const lam = -Math.log(1 - Math.min(P, 0.999));
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const k = { L: c.L + 1, ix: c.ix * 2 + dx, iy: c.iy * 2 + dy }; k.n = this.count(k);
        if (!k.n) continue;
        k.lo = logit(THREE.MathUtils.clamp(1 - Math.exp(-lam * k.n / c.n), 0.005, 0.995));
        out.push(k);
      }
    }
    this.cells = out;
  }

  // one noisy reading per live cell
  sweep(progress) {
    const q = 0.64 + 0.24 * progress, llr = Math.log(q / (1 - q));
    for (const c of this.cells) {
      const t = this.truth(c), read = Math.random() < q ? t : !t;
      c.lo = THREE.MathUtils.clamp(c.lo + (read ? llr : -llr), -6, 6);
    }
  }

  paint(which) {
    const d = this.tex[which].image.data; d.fill(0);
    for (const c of this.cells) {
      const { x0, y0, s } = this.span(c), P = sig(c.lo);
      for (let y = y0; y < y0 + s; y++) for (let x = x0; x < x0 + s; x++) {
        const i = (y * FX + x) * 4;
        d[i] = Math.round(P * 255); d[i + 1] = 255; d[i + 2] = c.L * 64; d[i + 3] = 255;
      }
    }
    this.tex[which].needsUpdate = true;
  }

  // share of the city's windows the grid currently rates as cold
  stats() {
    let cold = 0, hot = 0;
    for (const c of this.cells) { const P = sig(c.lo); if (P < 0.12) cold += c.n; else hot++; }
    return { hotCells: hot, ruledOut: cold / this.Wtot, level: Math.max(0, ...this.cells.map((c) => c.L)) };
  }

  // elapsed: seconds since the mission started; look: where the scope is and how hard you're looking
  update(dt, { elapsed, timeLimit, playing, aimLon, aimLat, fov, viewPx, scopeFrac }) {
    this.u.uTime.value += dt;
    if (!this.enabled) { this.mesh.visible = false; return; }
    this.u.uDegPx.value = fov / viewPx;
    // fade the grid out as you zoom in deep: by then you are looking at a single building
    this.u.uFade.value = THREE.MathUtils.smoothstep(fov, 0.4, 3.0) * (this.hidden ? 0 : 1);
    if (!playing) return;
    const progress = Math.min(1, elapsed / timeLimit);
    if (elapsed >= this.nextAt) {
      const first = !this.on;
      this.on = true; this.mesh.visible = true;
      // previous state into the back buffer, new state into the front, then sweep across
      this.paint(1);
      if (!first) { if (this.sweeps <= this.cfg.refines) this.refine(); this.sweep(progress); }
      this.sweeps++;
      this.paint(0);
      this.u.uSweepLon.value = aimLon + 180;          // the front starts behind you and comes round
      this.sweepT = 0;
      this.nextAt += this.cfg.every;
      this.hooks.onSweep?.(this, first);
    }
    if (!this.on) return;
    this.u.uOn.value = Math.min(1, this.u.uOn.value + dt / 2);
    if (this.sweepT < 1) { this.sweepT = Math.min(1, this.sweepT + dt / 2.2); this.u.uSweep.value = this.sweepT; }
    this.nextIn = this.nextAt - elapsed;
    // your own search: cells under the scope cool off while you look at them closely enough to
    // tell a jacket colour (windows a few dozen pixels tall)
    const ppd = viewPx / fov, det = THREE.MathUtils.smoothstep(ppd, 22, 55);
    if (det <= 0) return;
    const R = fov / 2 * scopeFrac, n = 5, tau = 5, hit = new Map();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const ox = (i / (n - 1) - 0.5) * 2 * R * 0.7, oy = (j / (n - 1) - 0.5) * 2 * R * 0.7;
      const lat = aimLat + oy, lon = aimLon + ox / Math.max(0.2, Math.cos(lat * Math.PI / 180));
      const f = this.fIndex(lon, lat), fx = f % FX, fy = (f / FX) | 0;
      const c = this.cells.find((c) => { const s = this.span(c); return fx >= s.x0 && fx < s.x0 + s.s && fy >= s.y0 && fy < s.y0 + s.s; });
      if (c) hit.set(c, (hit.get(c) || 0) + 1 / (n * n));
    }
    let changed = false;
    for (const [c, frac] of hit) {
      const before = c.lo;
      c.lo = Math.max(logit(0.03), c.lo - det * dt * frac / tau);
      if (sig(before) >= 0.12 !== sig(c.lo) >= 0.12) changed = true;
      c.dirty = true;
    }
    // repaint a few times a second (only the front buffer; the sweep animation is long done)
    this.repaintT = (this.repaintT || 0) - dt;
    if ((changed || this.repaintT <= 0) && this.sweepT >= 1) { this.paint(0); this.repaintT = 0.25; }
  }
}
