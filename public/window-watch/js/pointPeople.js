// Point people: a person is a point and a few bits, nothing else.
//
//   stored    window index, x along the window (metres), 16 attribute bits, a seed
//   drawn     by one shader over the whole sphere. Each screen pixel looks up its lon/lat cell in
//             a spatial hash (a texture), gets the 0-3 people whose window covers that cell, maps
//             the ray into each window (its homography) and evaluates the person as a signed
//             distance function: head, torso, arms, jacket colour, hat, phone, mug, glasses,
//             scarf, all chosen by the bits. So the cost is per pixel, not per person: 60 people
//             or 6,000 is the same single draw call.
//   hit       the same hash on the CPU: one cell, a couple of candidates, the same SDF in JS.
//   deep zoom js/formula.js includes the same GLSL (personGLSL) and evaluates it in exact window
//             metres, so a point person stays sharp at 20,000×.
//
// The conventional way (js/windowPeople.js) gives every person a sprite sheet and one mesh per
// window of their floor: 600 people would be ~6,000 meshes and 600 textures.
import * as THREE from 'three';
import { RADIUS, lonLatToDir, dirToLonLat } from './world.js';

export const JACKETS = [
  ['red', '#c8202c'], ['green', '#2f8a48'], ['white', '#e8e8e2'], ['yellow', '#d0a630'],
  ['black', '#1d1e22'], ['grey', '#6d6f75'], ['navy', '#24324f'], ['brown', '#6b4a33'],
];
const JW = [0.08, 0.08, 0.08, 0.06, 0.2, 0.18, 0.18, 0.14];

// ---------------------------------------------------------------- the person, in GLSL
// q: metres, origin at the window sill below the person's centre, y up. Returns colour + coverage.
export const personGLSL = /* glsl */`
float pp_h(vec2 p){ p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float pp_n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(pp_h(i), pp_h(i+vec2(1,0)), f.x), mix(pp_h(i+vec2(0,1)), pp_h(i+vec2(1,1)), f.x), f.y); }
float pp_detail(vec2 m, float px){
  float l = -log2(px * 3.0), k0 = floor(l) - 4.0, fr = fract(l), s = 0.0, ws = 0.0;
  for (int i = 0; i < 5; i++) { float k = k0 + float(i), w = i == 0 ? 1.0 - fr : i == 4 ? fr : 1.0;
    s += w * (pp_n(m * exp2(k) + k * 17.31) - 0.5); ws += w; }
  return s / ws;
}
float sdBox(vec2 p, vec2 b, float r){ vec2 d = abs(p) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
float sdSeg(vec2 p, vec2 a, vec2 b, float r){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - r; }
float sdTri(vec2 p, vec2 p0, vec2 p1, vec2 p2){
  vec2 e0 = p1-p0, e1 = p2-p1, e2 = p0-p2, v0 = p-p0, v1 = p-p1, v2 = p-p2;
  vec2 pq0 = v0 - e0*clamp(dot(v0,e0)/dot(e0,e0), 0.0, 1.0), pq1 = v1 - e1*clamp(dot(v1,e1)/dot(e1,e1), 0.0, 1.0), pq2 = v2 - e2*clamp(dot(v2,e2)/dot(e2,e2), 0.0, 1.0);
  float s = sign(e0.x*e2.y - e0.y*e2.x);
  vec2 d = min(min(vec2(dot(pq0,pq0), s*(v0.x*e0.y-v0.y*e0.x)), vec2(dot(pq1,pq1), s*(v1.x*e1.y-v1.y*e1.x))), vec2(dot(pq2,pq2), s*(v2.x*e2.y-v2.y*e2.x)));
  return -sqrt(d.x)*sign(d.y);
}
vec3 pp_jacket(int i){
  ${JACKETS.map(([, c], i) => { const v = new THREE.Color(c); return `if (i == ${i}) return vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)});`; }).join(' ')}
  return vec3(0.4);
}
// paint layer: coverage of a shape with distance d, at pixel size px
#define PP_LAYER(d, c) { float a_ = clamp(0.5 - (d) / px, 0.0, 1.0); col = mix(col, c, a_); cov = max(cov, a_); }
vec4 ppPerson(vec2 q, int bits, float seed, float time, float px, float fall){
  px = max(px, 1e-7);
  // knocked down: tip over the sill and sink below it
  if (fall > 0.0) { float a = min(0.55, fall * 1.4) * (fract(seed * 7.0) > 0.5 ? 1.0 : -1.0); float c = cos(a), s = sin(a);
    q = vec2(c*q.x + s*q.y, -s*q.x + c*q.y); q.y += pow(max(0.0, fall - 0.25), 2.0) * 1.6; }
  q.x += sin(time * 0.7 + seed * 3.0) * 0.008 * q.y;                    // weight shifting
  if (abs(q.x) > 0.36 || q.y > 1.02 || q.y < -0.4) return vec4(0.0);     // outside the person: done
  bool fine = px < 0.02;                                                 // detail octaves only once they can show
  int jk = bits & 15; bool hat = (bits & 16) != 0, phone = (bits & 32) != 0, mug = (bits & 64) != 0,
    specs = (bits & 128) != 0, scarf = (bits & 256) != 0, puffer = (bits & 512) != 0, tie = (bits & 16384) != 0;
  int sk = (bits >> 10) & 3, hr = (bits >> 12) & 3;
  vec3 skin = sk == 0 ? vec3(0.87, 0.68, 0.55) : sk == 1 ? vec3(0.66, 0.47, 0.34) : sk == 2 ? vec3(0.45, 0.3, 0.21) : vec3(0.3, 0.2, 0.14);
  vec3 hair = hr == 0 ? vec3(0.08, 0.06, 0.05) : hr == 1 ? vec3(0.3, 0.19, 0.1) : hr == 2 ? vec3(0.62, 0.5, 0.32) : vec3(0.55, 0.55, 0.55);
  vec3 J = pp_jacket(jk), col = vec3(0.0); float cov = 0.0;
  float bob = sin(time * 1.3 + seed) * 0.004;
  vec2 hc = vec2(sin(time * 0.4 + seed * 5.0) * 0.01, 0.72 + bob);       // head centre
  // arms first (behind the hands, beside the torso)
  vec2 rh = phone ? vec2(0.1, 0.64) : vec2(0.2, -0.04), re = phone ? vec2(0.25, 0.32) : vec2(0.25, 0.2);
  vec2 lh = mug ? vec2(-0.05, 0.32) : vec2(-0.2, -0.04), le = mug ? vec2(-0.25, 0.24) : vec2(-0.25, 0.2);
  vec3 sleeve = J * 0.82;
  PP_LAYER(min(sdSeg(q, vec2(0.18, 0.5), re, 0.058), sdSeg(q, re, rh, 0.05)), sleeve)
  PP_LAYER(min(sdSeg(q, vec2(-0.18, 0.5), le, 0.058), sdSeg(q, le, lh, 0.05)), sleeve)
  // torso, with lapels and a shirt V, or a quilted puffer
  vec2 tq = q - vec2(0.0, 0.2); float dt = sdBox(tq, vec2(0.2, 0.34), 0.08);
  vec3 tc = J;
  if (puffer) tc *= 0.78 + 0.22 * sin(3.14159 * fract(q.y / 0.075));
  else {
    float v = abs(q.x) - (0.56 - q.y) * 0.3;
    if (q.y > 0.28 && v < 0.0) tc = mix(vec3(0.9, 0.9, 0.88), vec3(0.1, 0.12, 0.2), tie && abs(q.x) < 0.017 ? 1.0 : 0.0);
    tc *= 1.0 - 0.25 * smoothstep(0.012, 0.0, abs(v));               // lapel edge
  }
  // cloth: plain weave of 1.1 mm threads, fibres, then octaves (only once you can see them)
  vec2 th = q / 0.0011, ci = floor(th), cf = fract(th); float ov = mod(ci.x + ci.y, 2.0);
  float weave = ((0.55 + 0.45 * sin(3.14159 * (ov > 0.5 ? cf.y : cf.x))) - 0.62) * (1.0 - smoothstep(0.00025, 0.0007, px));
  float clothD = 1.0 + 0.8 * weave + (fine ? 0.7 * pp_detail(q * (ov > 0.5 ? vec2(0.15, 3.0) : vec2(3.0, 0.15)), px) * (1.0 - smoothstep(0.004, 0.02, px)) : 0.0);
  tc *= 0.72 + 0.28 * smoothstep(0.0, 0.09, -dt);                         // rounder: darker towards the outline
  PP_LAYER(dt, tc * clothD)
  PP_LAYER(sdBox(q - vec2(0.0, 0.6 + bob), vec2(0.045, 0.06), 0.02), skin * 0.85)
  if (scarf) { PP_LAYER(sdBox(q - vec2(0.0, 0.56), vec2(0.11, 0.035), 0.025), vec3(0.72, 0.1, 0.12) * clothD)
               PP_LAYER(sdBox(q - vec2(0.06, 0.44), vec2(0.03, 0.1), 0.012), vec3(0.65, 0.08, 0.1) * clothD) }
  // hands, phone, mug
  PP_LAYER(length(q - rh) - 0.045, skin)
  PP_LAYER(length(q - lh) - 0.045, skin)
  if (phone) { PP_LAYER(sdBox(q - vec2(0.085, 0.69), vec2(0.022, 0.046), 0.006), vec3(0.05))
               PP_LAYER(length(q - rh) - 0.04, skin) }
  if (mug) { PP_LAYER(abs(length(q - vec2(0.02, 0.36)) - 0.028) - 0.007, vec3(0.92))
             PP_LAYER(sdBox(q - vec2(-0.03, 0.36), vec2(0.04, 0.05), 0.008), vec3(0.93, 0.92, 0.88))
             PP_LAYER(length(q - lh) - 0.04, skin) }
  // head: face, hair, eyes, glasses, hat
  vec2 hq = (q - hc) * vec2(1.0, 0.86);
  float dh = length(hq) - 0.1;
  vec3 face = skin * (0.92 + 0.12 * (q.y - hc.y) / 0.1) * (0.75 + 0.25 * smoothstep(0.0, 0.05, -dh)) * (1.0 + (fine ? 0.15 * pp_detail(q * 3.0, px) * (1.0 - smoothstep(0.003, 0.01, px)) : 0.0));
  PP_LAYER(min(length(q - hc - vec2(0.1, -0.01)) - 0.022, length(q - hc - vec2(-0.1, -0.01)) - 0.022), skin * 0.85)   // ears
  PP_LAYER(dh, face)
  float hairD = max(dh - 0.008, -(q.y - hc.y - 0.035 + 0.03 * abs(q.x - hc.x) * 0.0 - 0.012 * sin((q.x - hc.x) * 40.0 + seed)));
  PP_LAYER(hairD, hair * (1.0 + (fine ? 0.4 * pp_detail(vec2(q.x * 12.0, q.y), px) : 0.0)))
  vec2 e1 = hc + vec2(-0.035, 0.005), e2 = hc + vec2(0.035, 0.005);
  PP_LAYER(min(length(q - e1), length(q - e2)) - 0.009, vec3(0.08))
  PP_LAYER(min(length(q - e1), length(q - e2)) - 0.0035, vec3(0.9))
  PP_LAYER(sdBox(q - hc - vec2(0.0, -0.055), vec2(0.022, 0.003), 0.002), skin * 0.55)                              // mouth
  if (specs) PP_LAYER(min(min(abs(length(q - e1) - 0.024), abs(length(q - e2) - 0.024)) - 0.0035, sdBox(q - hc - vec2(0.0, 0.007), vec2(0.012, 0.002), 0.001)), vec3(0.06))
  if (hat) { PP_LAYER(sdTri(q, hc + vec2(-0.1, 0.07), hc + vec2(0.1, 0.07), hc + vec2(0.17, 0.24)), vec3(0.8, 0.1, 0.12) * clothD)
             PP_LAYER(sdBox(q - hc - vec2(0.0, 0.075), vec2(0.115, 0.022), 0.016), vec3(0.95) * (1.0 + (fine ? 0.3 * pp_detail(q * 4.0, px) : 0.0)))
             PP_LAYER(length(q - hc - vec2(0.17, 0.24)) - 0.03, vec3(0.95)) }
  return vec4(col, cov);
}`;

// ---------------------------------------------------------------- the same shapes in JS (hit tests)
const box = (px, py, bx, by, r) => { const dx = Math.abs(px) - bx + r, dy = Math.abs(py) - by + r; return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r; };
const seg = (px, py, ax, ay, bx, by, r) => { const pax = px - ax, pay = py - ay, bax = bx - ax, bay = by - ay; const h = Math.min(1, Math.max(0, (pax * bax + pay * bay) / (bax * bax + bay * bay))); return Math.hypot(pax - bax * h, pay - bay * h) - r; };
export function personSDF(x, y, bits) {
  const phone = bits & 32, mug = bits & 64;
  const [rhx, rhy] = phone ? [0.1, 0.64] : [0.2, -0.04], [rex, rey] = phone ? [0.25, 0.32] : [0.25, 0.2];
  const [lhx, lhy] = mug ? [-0.05, 0.32] : [-0.2, -0.04], [lex, ley] = mug ? [-0.25, 0.24] : [-0.25, 0.2];
  return Math.min(
    box(x, y - 0.2, 0.2, 0.34, 0.08), box(x, y - 0.6, 0.045, 0.06, 0.02), Math.hypot(x, (y - 0.72) * 0.86) - 0.1,
    seg(x, y, 0.18, 0.5, rex, rey, 0.058), seg(x, y, rex, rey, rhx, rhy, 0.05),
    seg(x, y, -0.18, 0.5, lex, ley, 0.058), seg(x, y, lex, ley, lhx, lhy, 0.05),
    bits & 16 ? box(x, y - 0.85, 0.12, 0.1, 0.03) : 1,
  );
}

// ---------------------------------------------------------------- population
export function attrsOf(a) {
  return { jacket: JACKETS[a.jk][0], hat: a.hat ? 'santa' : 'none', phone: !!a.phone, mug: !!a.mug, glasses: !!a.specs, scarf: a.scarf ? 'red' : 'none', style: a.puffer ? 'puffer' : 'plain' };
}
const FORCE = {
  red: (a) => { a.jk = 0; }, green: (a) => { a.jk = 1; }, white: (a) => { a.jk = 2; }, yellow: (a) => { a.jk = 3; },
  santa: (a) => { a.hat = 1; }, phone: (a) => { a.phone = 1; a.mug = 0; }, mug: (a) => { a.mug = 1; }, glasses: (a) => { a.specs = 1; },
  scarf: (a) => { a.scarf = 1; }, puffer: (a) => { a.puffer = 1; },
};
function randomAttrs(rnd) {
  let r = rnd(), jk = 0; for (; jk < JW.length - 1; jk++) { r -= JW[jk]; if (r < 0) break; }
  const a = { jk, hat: rnd() < 0.08, phone: rnd() < 0.12, mug: rnd() < 0.12, specs: rnd() < 0.25, scarf: rnd() < 0.08, puffer: rnd() < 0.2,
    skin: Math.floor(rnd() * 4), hair: Math.floor(rnd() * 4), tie: rnd() < 0.4 };
  if (a.phone && a.mug) a.mug = false;
  return a;
}
export function bitsOf(a) {
  return a.jk | (a.hat ? 16 : 0) | (a.phone ? 32 : 0) | (a.mug ? 64 : 0) | (a.specs ? 128 : 0) | (a.scarf ? 256 : 0) | (a.puffer ? 512 : 0) | (a.skin << 10) | (a.hair << 12) | (a.tie ? 16384 : 0);
}
// nT people who match the rule, nD who don't
export function makePopulation(rule, nT, nD, rnd) {
  const out = [];
  for (let i = 0; i < nT; i++) { const a = randomAttrs(rnd); FORCE[rule.id]?.(a); out.push(a); }
  for (let i = 0; i < nD; i++) { let a, k = 0; do { a = randomAttrs(rnd); } while (rule.test(attrsOf(a)) && k++ < 50); out.push(a); }
  return out;
}
// enough fake people for applyRule() to accept any rule
export function ruleCatalogue(rules, n) {
  const rnd = Math.random, out = [];
  for (const r of rules) for (let i = 0; i < n; i++) { const a = randomAttrs(rnd); FORCE[r.id]?.(a); out.push(attrsOf(a)); }
  return out;
}

// ---------------------------------------------------------------- the layer
const TW = 1024;                 // data texture width
const CELL = 0.5;                // hash cell, degrees
const MAXC = 6;                  // people per cell the shader looks at

const vert = /* glsl */`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */`
precision highp float; precision highp int;
uniform sampler2D uCells, uIdx, uPts, uWins, uPano; uniform float uLat0, uTime; uniform vec2 uGrid;
varying vec3 vDir;
${personGLSL}
vec4 tf(sampler2D t, int i, int row){ return texelFetch(t, ivec2(i % ${TW}, row + (i / ${TW}) * 4), 0); }
void main(){
  vec3 d = normalize(vDir);
  float lon = degrees(atan(d.z, d.x)); if (lon < 0.0) lon += 360.0;
  float lat = degrees(asin(clamp(d.y, -1.0, 1.0)));
  ivec2 c = ivec2(int(lon / ${CELL.toFixed(2)}), int((lat - uLat0) / ${CELL.toFixed(2)}));
  if (c.y < 0 || c.y >= int(uGrid.y)) discard;
  vec4 cell = texelFetch(uCells, c, 0);
  int start = int(cell.x), n = min(int(cell.y), ${MAXC});
  if (n == 0) discard;
  float pxAng = length(fwidth(d));                                  // radians per pixel
  for (int k = 0; k < ${MAXC}; k++) {
    if (k >= n) break;
    int id = int(texelFetch(uIdx, ivec2((start + k) % ${TW}, (start + k) / ${TW}), 0).r);
    vec4 P0 = tf(uPts, id, 0), P1 = tf(uPts, id, 1);
    if (P1.x > 1.5 || P1.z < 0.01) continue;                       // down, or stepped away
    int wi = int(P0.x);
    vec4 A0 = tf(uWins, wi, 0), A1 = tf(uWins, wi, 1), A2 = tf(uWins, wi, 2), A3 = tf(uWins, wi, 3);
    vec3 h = vec3(dot(A0.xyz, d), dot(A1.xyz, d), dot(A2.xyz, d));
    if (h.z <= 0.0) continue;
    vec2 st = h.xy / h.z;
    vec2 e = min(st, 1.0 - st);
    if (e.x < 0.0 || e.y < 0.0) continue;
    vec2 W = vec2(A0.w, A1.w);
    vec2 m = st * W;
    vec2 q = vec2(m.x - P0.y, (W.y - m.y) - A3.z);
    float px = pxAng * A3.w;                                         // metres per pixel at this window's range
    float fall = P1.x > 0.5 ? uTime - P1.y : 0.0;
    vec4 pp = ppPerson(q, int(P0.z), P0.w, uTime, px, fall);
    if (pp.a < 0.01) continue;
    // behind the glass: the photo's frames stay in front, the room light colours them, the glass reflects
    float lonr = atan(d.z, d.x), latr = asin(clamp(d.y, -1.0, 1.0));
    vec3 Ph = texture2D(uPano, vec2(fract(lonr / 6.2831853), latr / 3.1415927 + 0.5)).rgb;
    float l = dot(Ph, vec3(0.2126, 0.7152, 0.0722));
    float gm = smoothstep(0.0, 0.04, min(e.x, e.y)) * mix(1.0, smoothstep(A2.w * 1.05, A2.w * 0.78, l), A3.x);
    vec3 col = pp.rgb * mix(vec3(0.24, 0.27, 0.34), vec3(1.0, 0.9, 0.78), A3.y) * vec3(0.86, 0.9, 0.95);
    col += Ph * 0.22;
    gl_FragColor = vec4(col, pp.a * gm * P1.z);
    #include <colorspace_fragment>
    return;
  }
  discard;
}`;

export class PointPeople {
  // wp: a WindowPeople built with no crowd (it owns the windows and their rooms)
  constructor(scene, mission, world, wp, pop, rnd) {
    this.wp = wp; this.world = world; this.mission = mission;
    const W = wp.win;
    this.lat0 = Math.floor(Math.min(...W.map((w) => w.lat)) - 4); this.lat1 = Math.ceil(Math.max(...W.map((w) => w.lat)) + 4);
    this.GX = Math.round(360 / CELL); this.GY = Math.ceil((this.lat1 - this.lat0) / CELL);
    // ---- windows: inverse homography rows, size, glass key, light, perspective lift, range
    const wt = new Float32Array(TW * 4 * Math.ceil(W.length / TW) * 4);
    const put = (t, i, row, v) => { const o = ((row + Math.floor(i / TW) * 4) * TW + (i % TW)) * 4; t.set(v, o); };
    this.wbox = W.map((w, i) => {
      const e = w.Ainv.elements, look = Math.max(0, -w.lat) * Math.PI / 180;
      w.lift = 0.4 * Math.tan(look);
      put(wt, i, 0, [e[0], e[3], e[6], w.wM]); put(wt, i, 1, [e[1], e[4], e[7], w.hM]); put(wt, i, 2, [e[2], e[5], e[8], w.fac]);
      put(wt, i, 3, [w.useMask, 0, w.lift, w.dist]);
      // lon/lat bounds of the window quad
      const cs = [[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0], [0.5, 1]].map(([s, t]) => dirToLonLat(new THREE.Vector3(s, t, 1).applyMatrix3(w.A).normalize()));
      let lo0 = cs[0].lon, lo1 = lo0;
      for (const c of cs) { let d = ((c.lon - cs[0].lon + 540) % 360) - 180; lo0 = Math.min(lo0, cs[0].lon + d); lo1 = Math.max(lo1, cs[0].lon + d); }
      return { lo0, lo1, la0: Math.min(...cs.map((c) => c.lat)), la1: Math.max(...cs.map((c) => c.lat)) };
    });
    this.winTex = this.dataTex(wt, Math.ceil(W.length / TW) * 4);
    // ---- people: one per window, in random windows
    const order = W.map((_, i) => i).sort(() => rnd() - 0.5);
    const n = Math.min(pop.length, W.length);
    this.list = []; this.byWin = new Map();
    const isT = mission.isTarget;
    for (let i = 0; i < n; i++) {
      const a = pop[i], wi = order[i], w = W[wi];
      const ax = Math.min(w.wM - 0.3, Math.max(0.3, 0.3 + rnd() * (w.wM - 0.6)));
      const attrs = attrsOf(a);
      const p = { id: i, wi, ax, a, attrs, bits: bitsOf(a), seed: rnd() * 100, isTarget: isT(attrs), state: 'idle', t0: 0, fade: 1, away: 0, wait: 5 + rnd() * 30,
        def: { jacket: attrs.jacket, lon: w.lon, lat: w.lat, dist: Math.round(w.dist) }, meshes: [], sprite: attrs };
      this.list.push(p); this.byWin.set(wi, p);
      if (rnd() < 0.55) w.lightTarget = 1;
    }
    this.targetsTotal = this.list.filter((p) => p.isTarget).length;
    this.ptsData = new Float32Array(TW * 4 * Math.ceil(n / TW) * 4);
    this.ptsTex = this.dataTex(this.ptsData, Math.ceil(n / TW) * 4);
    for (const p of this.list) this.writePoint(p);
    // ---- spatial hash: each cell lists the people whose window overlaps it
    const cells = Array.from({ length: this.GX * this.GY }, () => []);
    for (const p of this.list) {
      const b = this.wbox[p.wi];
      for (let la = Math.floor((b.la0 - this.lat0) / CELL); la <= Math.floor((b.la1 - this.lat0) / CELL); la++)
        for (let lo = Math.floor(b.lo0 / CELL); lo <= Math.floor(b.lo1 / CELL); lo++) {
          const x = ((lo % this.GX) + this.GX) % this.GX;
          if (la >= 0 && la < this.GY) cells[la * this.GX + x].push(p.id);
        }
    }
    this.cells = cells;
    const ct = new Float32Array(this.GX * this.GY * 4), ids = [];
    cells.forEach((c, i) => { ct[i * 4] = ids.length; ct[i * 4 + 1] = c.length; ids.push(...c); });
    this.maxPerCell = cells.reduce((m, c) => Math.max(m, c.length), 0);
    this.cellTex = new THREE.DataTexture(ct, this.GX, this.GY, THREE.RGBAFormat, THREE.FloatType); this.cellTex.needsUpdate = true;
    const it = new Float32Array(TW * Math.max(1, Math.ceil(ids.length / TW)) * 4); ids.forEach((id, k) => { it[k * 4] = id; });
    this.idxTex = new THREE.DataTexture(it, TW, Math.max(1, Math.ceil(ids.length / TW)), THREE.RGBAFormat, THREE.FloatType); this.idxTex.needsUpdate = true;
    this.hashEntries = ids.length;
    // ---- the one draw call: a band of the sphere, as tall as the windows go
    const D = Math.PI / 180;
    const geo = new THREE.SphereGeometry(RADIUS * 0.991, 128, 32, 0, Math.PI * 2, (90 - this.lat1) * D, (this.lat1 - this.lat0) * D); geo.scale(-1, 1, 1);
    this.u = { uCells: { value: this.cellTex }, uIdx: { value: this.idxTex }, uPts: { value: this.ptsTex }, uWins: { value: this.winTex }, uPano: { value: world.sources[0].tex },
      uLat0: { value: this.lat0 }, uTime: { value: 0 }, uGrid: { value: new THREE.Vector2(this.GX, this.GY) } };
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false }));
    this.mesh.renderOrder = 6;
    scene.add(this.mesh);
    this.lightT = 0;
  }
  get win() { return this.wp.win; }
  dataTex(data, h) { const t = new THREE.DataTexture(data, TW, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }
  writePoint(p) {
    const o0 = ((0 + Math.floor(p.id / TW) * 4) * TW + (p.id % TW)) * 4, o1 = ((1 + Math.floor(p.id / TW) * 4) * TW + (p.id % TW)) * 4;
    this.ptsData.set([p.wi, p.ax, p.bits, p.seed], o0);
    this.ptsData.set([p.state === 'idle' ? 0 : p.state === 'falling' ? 1 : 2, p.t0, p.fade, 0], o1);
    this.ptsTex.needsUpdate = true;
  }
  pointIn(wi) { return this.byWin.get(wi); }

  reset() { for (const p of this.list) { p.state = 'idle'; p.fade = 1; p.away = 0; this.writePoint(p); } }

  update(t, dt = 0) {
    this.time = t; this.u.uTime.value = t;
    this.wp.update(t, dt);                      // room lights
    let dirty = false;
    for (const p of this.list) {
      const f0 = p.fade, s0 = p.state;
      if (p.state === 'idle') {
        // now and then someone steps away from the glass for a few seconds
        if (p.away > 0) { p.away -= dt; p.fade = Math.max(0, p.fade - dt * 1.5); }
        else { p.fade = Math.min(1, p.fade + dt * 1.5); if ((p.wait -= dt) <= 0) { p.wait = 15 + Math.random() * 40; if (Math.random() < 0.3) p.away = 3 + Math.random() * 5; } }
      }
      if (p.state === 'falling' && t - p.t0 > 1.6) p.state = 'down';
      if (p.fade !== f0 || p.state !== s0) { this.writePoint(p); dirty = true; }
    }
    // room light into the window texture, a few times a second
    if ((this.lightT -= dt) <= 0 || dt === 0) {
      this.lightT = 0.15;
      const d = this.winTex.image.data;
      this.win.forEach((w, i) => { d[((3 + Math.floor(i / TW) * 4) * TW + (i % TW)) * 4 + 1] = w.shown ?? w.light; });
      this.winTex.needsUpdate = true;
    }
    void dirty;
  }

  // the same hash and the same shapes on the CPU
  candidates(dir) {
    const { lon, lat } = dirToLonLat(dir);
    const c = this.cells[Math.floor((lat - this.lat0) / CELL) * this.GX + (Math.floor(lon / CELL) % this.GX)];
    return c ? c.map((id) => this.list[id]) : [];
  }
  hitPerson(p, dir) {
    const w = this.win[p.wi], v = dir.clone().applyMatrix3(w.Ainv);
    if (v.z <= 0) return false;
    const s = v.x / v.z, t = v.y / v.z;
    if (s < 0.02 || s > 0.98 || t < 0.02 || t > 0.98) return false;
    const x = s * w.wM - p.ax, y = (w.hM - t * w.hM) - w.lift;
    return personSDF(x, y, p.bits) < 0.03;           // 3 cm, like the sprite people's probes
  }
  shoot(dir) {
    this.lastCandidates = 0;
    for (const p of this.candidates(dir)) {
      this.lastCandidates++;
      if (p.state !== 'idle' || p.fade < 0.3) continue;
      if (this.hitPerson(p, dir)) return { person: p, point: dir.clone().multiplyScalar(RADIUS * 0.98) };
    }
    return null;
  }
  knockDown(p, t) { p.state = 'falling'; p.t0 = t; this.writePoint(p); }
}
