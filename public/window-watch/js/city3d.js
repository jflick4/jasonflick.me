// An analytic 3D city, ray-traced on the GPU straight into the view sphere.
//
// The game's rule still holds: the player sits at the centre of a sphere and the world is
// whatever is painted on its inside. Here that painting is computed instead of photographed.
// For every texel (a direction) a fragment shader casts a ray into a city made of maths:
//   - the city is an infinite grid (avenues every 80 m, cross streets every 100 m); each
//     10 m cell is street or part of a building lot whose height comes from an integer hash,
//     so nothing is stored and the city never ends;
//   - rays walk the grid with a 2D DDA (Amanatides & Woo) and hit buildings with slab tests;
//   - lit windows use interior mapping: a second ray inside a virtual room gives real depth;
//   - people are flat cut-outs standing 1.1 m inside their room, so the sill hides their legs;
//   - the wet road reflects a second traced ray; cars and lamps add glow along the way.
// Because the city is a function, any part of the sphere can be re-rendered at any
// resolution: the scope's zoom re-traces what you look at at screen resolution, and the
// same shader answers "what is under the crosshair, and how far away?" for one pixel (picking).
import * as THREE from 'three';
import { RADIUS, D2R } from './world.js';

export const MAXP = 48;
export const EYE = new THREE.Vector3(-9.55, 27.6, 45);

// ---------------------------------------------------------------- shared integer hash (JS)
function pcg(v) {
  const s = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}
export function h3(x, y, z) {
  return pcg((Math.imul(x, 73856093) ^ pcg((Math.imul(y, 19349663) ^ pcg(Math.imul(z, 83492791) >>> 0)) >>> 0)) >>> 0) / 4294967295;
}
const imod = (a, m) => ((a % m) + m) % m;
const fdiv = (a, m) => (a - imod(a, m)) / m;

// Same cell rule as the shader's cellAt()
export function cellAt(i, k, playerG) {
  const ii = imod(i + 1, 8), kk = imod(k, 10);
  if (ii < 2 || kk === 0) return { street: true };
  const A = fdiv(i + 1, 8), half = ii <= 4 ? 0 : 1, facing = half === 0 ? A : A + 1;
  const Kb = fdiv(k, 10), gz = Math.floor((kk - 1) / 3);
  const g = [A * 2 + half, Kb * 3 + gz];
  const main = facing === 0;
  const r = h3(g[0], g[1], 7), r2 = h3(g[0], g[1], 11);
  let h = main ? 15 + 30 * r : (r < 0.14 ? 140 + 160 * r2 : 24 + 100 * Math.pow(r2, 1.6));
  if (playerG && g[0] === playerG[0] && g[1] === playerG[1]) h = 34.3;
  return { street: false, g, main, h: 1 + Math.floor(h / 3.3) * 3.3 };
}
export function playerGroup() {
  const c = cellAt(Math.floor(EYE.x / 10) - 1, Math.floor(EYE.z / 10), null); // our building is the lot just west
  return c.g;
}

// Window grid, matching the shader
export const WIN = { floor0: 4.0, floorH: 3.3, colW: 2.6, fx0: 0.25, fx1: 0.75, fy0: 0.27, fy1: 0.82 };
export function windowLit(g, face, fl, col) { return h3(g[0] * 131 + face, g[1] * 977 + fl, col) < 0.47; }

// ---------------------------------------------------------------- GLSL
const vert = /* glsl */`
out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const frag = /* glsl */`
precision highp float; precision highp int;
layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor
in vec2 vUv;
uniform vec4 uRegion;            // lon0, lon1, lat0, lat1 (degrees)
uniform vec3 uEye;
uniform ivec2 uPlayerG;
uniform int uNoRoom;             // 1: no room behind the player (for exporting a full 360)
uniform float uFogK;              // fog density per metre
uniform int uPick;               // 1: output (person id, distance, kind) instead of colour
uniform vec4 pA[${MAXP}];        // window centre xyz, facing (0:+x 1:-x 2:+z 3:-z)
uniform vec4 pB[${MAXP}];        // jacket rgb, fall 0..1
uniform vec4 pC[${MAXP}];        // skin rgb, hat (0 none, 1 santa, 2 beanie)
uniform vec4 pD[${MAXP}];        // offset along wall, hair rgb packed in yzw
uniform int pN;

uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h3(int x, int y, int z){ return float(pcg(uint(x) * 73856093u ^ pcg(uint(y) * 19349663u ^ pcg(uint(z) * 83492791u)))) / 4294967295.0; }
int imod(int a, int m){ int r = a % m; return r < 0 ? r + m : r; }
int fdiv(int a, int m){ return (a - imod(a, m)) / m; }
float hf(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hf(i), hf(i+vec2(1,0)), f.x), mix(hf(i+vec2(0,1)), hf(i+vec2(1,1)), f.x), f.y); }

struct Cell { bool street; float h; ivec2 g; bool main; };
Cell cellAt(int i, int k){
  Cell c; c.street = true; c.h = 0.0; c.g = ivec2(0); c.main = false;
  int ii = imod(i + 1, 8), kk = imod(k, 10);
  if (ii < 2 || kk == 0) return c;
  c.street = false;
  int A = fdiv(i + 1, 8), hf_ = ii <= 4 ? 0 : 1, facing = hf_ == 0 ? A : A + 1;
  int Kb = fdiv(k, 10), gz = (kk - 1) / 3;
  c.g = ivec2(A * 2 + hf_, Kb * 3 + gz);
  c.main = facing == 0;
  float r = h3(c.g.x, c.g.y, 7), r2 = h3(c.g.x, c.g.y, 11);
  float h = c.main ? 15.0 + 30.0 * r : (r < 0.14 ? 140.0 + 160.0 * r2 : 24.0 + 100.0 * pow(r2, 1.6));
  if (c.g == uPlayerG) h = 34.3;
  c.h = 1.0 + floor(h / 3.3) * 3.3;
  return c;
}

const vec3 SKY_LO = vec3(0.16, 0.10, 0.09), SKY_HI = vec3(0.015, 0.018, 0.03), FOG = vec3(0.055, 0.042, 0.04);

vec3 sky(vec3 rd){
  float y = max(rd.y, 0.0);
  vec3 c = mix(SKY_LO, SKY_HI, pow(y, 0.45));
  c += 0.02 * vnoise(rd.xz / (rd.y + 0.15) * 2.0) * (1.0 - y);   // low cloud texture
  return c;
}

// Slab test; returns (tNear, tFar) and the entry normal
vec2 box(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax, out vec3 n){
  vec3 inv = 1.0 / rd;
  vec3 t0 = (bmin - ro) * inv, t1 = (bmax - ro) * inv;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  float tn = max(max(tmin.x, tmin.y), tmin.z), tf = min(min(tmax.x, tmax.y), tmax.z);
  n = tn == tmin.x ? vec3(-sign(rd.x), 0, 0) : tn == tmin.y ? vec3(0, -sign(rd.y), 0) : vec3(0, 0, -sign(rd.z));
  return vec2(tn, tf);
}

// ---------------------------------------------------------------- the person cut-out
// a: metres across (relative to window centre), b: metres above the room floor
vec4 person(int id, float a, float b){
  float fall = pB[id].w;
  b += fall * 1.15;                         // slump down behind the sill
  a -= (b - 1.0) * 0.35 * fall;             // and lean
  a -= pD[id].x;
  vec3 jacket = pB[id].rgb, skin = pC[id].rgb, hair = pD[id].yzw;
  float hat = pC[id].w;
  // Each part is a little ellipsoid seen face-on: its normal comes from where we are on it,
  // so the room lamp behind and above gives a rim light and the street gives a dim fill.
  vec3 col = vec3(0); float hit = 0.0; vec3 nrm = vec3(0, 0, 1);
  // torso: a tapered ellipse, shoulders 0.24 m, waist 0.19 m
  float top = 1.46;
  float w = mix(0.19, 0.24, smoothstep(0.7, 1.3, b)) - 0.06 * smoothstep(1.36, 1.47, b) * smoothstep(0.1, 0.24, abs(a));
  if (b < top && abs(a) < w) {
    float x = a / w;
    nrm = normalize(vec3(x, 0.25 * smoothstep(1.3, 1.46, b), sqrt(max(1.0 - x * x, 0.0))));
    col = jacket;
    if (abs(a) < 0.012 && b < 1.4) col *= 0.55;                                // zip
    if (b > 1.36 && abs(a) < 0.09 && abs(a) > 0.035) col *= 0.8;               // collar
    col *= 0.85 + 0.15 * vnoise(vec2(a * 40.0, b * 25.0));                      // fabric folds
    hit = 1.0;
  }
  // sleeves hanging at the sides, a little darker (in shadow of the body)
  float ax = abs(a) - 0.25;
  if (b > 0.75 && b < 1.42 && abs(ax + (1.42 - b) * 0.03) < 0.055) {
    float x = (ax + (1.42 - b) * 0.03) / 0.055;
    nrm = normalize(vec3(sign(a) * 0.6 + x * 0.4, 0.0, sqrt(max(1.0 - x * x, 0.0))));
    col = jacket * 0.8; hit = 1.0;
    if (b < 0.82) col = skin * 0.8;                                             // hands
  }
  // neck
  if (abs(a) < 0.05 && b > 1.38 && b < 1.56) { float x = a / 0.05; nrm = normalize(vec3(x, 0, sqrt(max(1.0 - x * x, 0.0)))); col = skin * 0.7; hit = 1.0; }
  // head
  vec2 q = vec2(a, b - 1.62) / vec2(0.088, 0.115);
  float hr = length(q);
  if (hr < 1.0) {
    nrm = normalize(vec3(q.x, q.y * 0.6, sqrt(max(1.0 - hr * hr, 0.0))));
    col = skin;
    if (abs(q.y + 0.05) < 0.08 && abs(abs(q.x) - 0.38) < 0.14) col *= 0.45;   // eye sockets
    if (abs(q.y + 0.55) < 0.06 && abs(q.x) < 0.3) col *= 0.7;                 // mouth line
    if (q.y > 0.2 - 0.1 * q.x * q.x || (q.y > -0.4 && abs(q.x) > 0.82)) col = hair;   // hair
    hit = 1.0;
  }
  if (hat > 0.5 && hat < 1.5) {           // santa hat
    float hb = b - 1.68;
    if (hb > 0.0 && hb < 0.2 && abs(a + hb * 0.4) < 0.1 - hb * 0.4) { col = vec3(0.6, 0.04, 0.05); hit = 1.0; nrm = vec3(0, 0.5, 0.8); }
    if (hb > -0.02 && hb < 0.03 && abs(a) < 0.1) { col = vec3(0.8); hit = 1.0; }
  } else if (hat > 1.5) {                  // beanie
    if (b > 1.64 && length(vec2(a, (b - 1.64) * 1.3)) < 0.1) { col = vec3(0.06, 0.08, 0.1); hit = 1.0; }
  }
  // light: key from the ceiling lamp behind-above (rim), soft fill from the window side
  vec3 Lk = normalize(vec3(0.3, 0.8, -0.6));
  float rim = pow(1.0 - nrm.z, 3.0) * 1.4;
  float key = max(dot(nrm, Lk), 0.0);
  float fill = 0.08 + 0.6 * pow(max(nrm.z, 0.0), 1.5) + 0.2 * nrm.y;
  float low = mix(0.55, 1.0, smoothstep(0.6, 1.4, b));        // the sill shades the lower body
  col *= (fill + 0.5 * key) * low + rim;
  return vec4(col, hit);
}

// ---------------------------------------------------------------- facade shading
vec3 rgbHash(ivec2 g){
  float r = h3(g.x, g.y, 3);
  vec3 brick = r < 0.45 ? vec3(0.30, 0.13, 0.09) : r < 0.7 ? vec3(0.24, 0.17, 0.13) : r < 0.88 ? vec3(0.28, 0.25, 0.22) : vec3(0.36, 0.31, 0.24);
  return brick * (0.75 + 0.5 * h3(g.x, g.y, 5));
}

// out: colour; pid = person id hit (-1 none)
vec3 shadeWall(vec3 pos, vec3 n, Cell cl, vec3 rd, bool detail, float dist, out int pid){
  pid = -1;
  int face = n.x > 0.5 ? 0 : n.x < -0.5 ? 1 : n.z > 0.5 ? 2 : 3;
  bool xw = abs(n.x) > 0.5;
  float along = xw ? pos.z : pos.x;
  vec3 axis = xw ? vec3(0, 0, 1) : vec3(1, 0, 0);
  vec3 base = rgbHash(cl.g);
  // street-lamp light on the lower floors, a little ambient from the city glow
  float lamp = 0.25 * exp(-pos.y / 9.0) + 0.06;
  vec3 col = base * lamp;
  // weathering: rain streaks and soot running down from the sills, patchy brick tone
  float streak = vnoise(vec2(along * 1.7, pos.y * 0.07)) * 0.6 + vnoise(vec2(along * 0.35, pos.y * 0.02)) * 0.4;
  col *= 0.7 + 0.45 * streak;
  if (detail) col *= 0.88 + 0.24 * h3(int(floor(along / 0.6 + floor(pos.y / 0.3) * 0.5)), int(floor(pos.y / 0.3)), 9);
  // brick courses and floor bands (only when there are pixels to show them)
  if (detail) col *= 0.9 + 0.1 * step(0.12, fract(pos.y / 0.3)) * step(0.06, fract(along / 0.6 + floor(pos.y / 0.3) * 0.5));
  float fyAll = (pos.y - 4.0) / 3.3;
  if (pos.y > 4.0 && fract(fyAll) < 0.06) col *= 1.25;
  if (pos.y > cl.h - 1.2) col = base * 0.12 + 0.02;                      // cornice / parapet
  if (pos.y > cl.h - 0.25) col = vec3(0.06);

  // shop fronts on the ground floor of main-avenue buildings
  if (pos.y < 4.0) {
    float sx = fract(along / 6.0);
    if (pos.y > 0.4 && pos.y < 3.1 && sx > 0.1 && sx < 0.9) {
      float r = h3(cl.g.x * 7 + int(floor(along / 6.0)), cl.g.y, 21);
      vec3 shop = r < 0.35 ? vec3(1.0, 0.75, 0.45) : r < 0.55 ? vec3(0.9, 0.95, 1.0) : r < 0.7 ? vec3(1.0, 0.3, 0.25) : vec3(0.05);
      col = shop * (0.6 + 0.4 * (1.0 - pos.y / 3.1)) * (cl.main ? 1.2 : 0.6);
    }
    if (pos.y > 3.1 && pos.y < 3.6) col = (h3(cl.g.x, cl.g.y, 31) < 0.5 ? vec3(0.25, 0.03, 0.03) : vec3(0.03, 0.12, 0.06)) * 0.6;
    return col;
  }
  int fl = int(floor(fyAll));
  float fy = fract(fyAll);
  int ci = int(floor(along / 2.6));
  float fx = fract(along / 2.6);
  // light spilling out of a lit window onto the brick around it, and shadow under the sill
  bool litHere = h3(cl.g.x * 131 + face, cl.g.y * 977 + fl, ci) < 0.47;
  if (litHere && pos.y < cl.h - 1.4) {
    vec2 dw = vec2((fx - 0.5) * 2.6, (fy - 0.545) * 3.3);
    col += vec3(1.0, 0.7, 0.4) * 0.05 * exp(-dot(dw, dw) * 1.6) * (0.6 + 0.4 * streak);
  }
  if (fx > 0.22 && fx < 0.78 && fy > 0.17 && fy < 0.24) col *= 1.0 - 0.45 * smoothstep(0.17, 0.24, fy);
  bool inWin = fx > 0.25 && fx < 0.75 && fy > 0.27 && fy < 0.82 && pos.y < cl.h - 1.4;
  // sill and lintel
  if (fx > 0.22 && fx < 0.78 && ((fy > 0.24 && fy < 0.27) || (fy > 0.82 && fy < 0.85)) && pos.y < cl.h - 1.4) col = base * lamp * 1.6 + 0.02;
  if (!inWin) return col;

  bool lit = litHere;
  float kind = h3(cl.g.x + face * 17, fl * 31 + cl.g.y, ci + 5);
  // window frame + mullions
  float wx = (fx - 0.25) / 0.5, wy = (fy - 0.27) / 0.55;
  bool frame = wx < 0.05 || wx > 0.95 || wy < 0.05 || wy > 0.95 || abs(wx - 0.5) < 0.025 || abs(wy - 0.62) < 0.02;
  if (!lit) {
    // dark glass: reflects the sky glow, slightly
    vec3 g = vec3(0.012, 0.014, 0.02) + 0.06 * sky(reflect(rd, n)) ;
    col = frame ? vec3(0.02) : g;
  } else {
    // ---- interior mapping: trace a ray through a 5 m deep room
    vec3 inward = -n;
    // the room is three window-bays wide (7.8 m), 5 m deep, centred on this window
    float a0 = (float(ci) * 2.6), y0 = 4.0 + float(fl) * 3.3, rw = 7.8;
    float da = dot(rd, axis), dd = dot(rd, inward), db = rd.y;
    float la = along - a0 + 2.6, lb = pos.y - y0;
    float tb = 5.0 / max(dd, 1e-4);
    float ta = da > 0.0 ? (rw - la) / da : -la / min(da, -1e-4);
    float tf = db > 0.0 ? (3.3 - lb) / db : -lb / min(db, -1e-4);
    float t = min(tb, min(ta, tf));
    float ha = la + da * t, hb = lb + db * t, hd = dd * t;
    vec3 warm = kind < 0.12 ? vec3(0.45, 0.6, 1.0) : kind < 0.2 ? vec3(1.0, 0.35, 0.3) : mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.86, 0.65), kind);
    float lampL = 1.0 - 0.6 * smoothstep(0.0, 4.5, abs(hb - 2.2) + abs(ha - 3.9) * 0.5);
    vec3 room;
    if (t == tb) room = warm * 0.75 * lampL * (h3(cl.g.x, fl, ci + 9) < 0.5 ? vec3(1.0, 0.92, 0.85) : vec3(0.8, 0.9, 0.85));   // back wall
    else if (t == tf) room = db > 0.0 ? warm * 0.95 : warm * vec3(0.4, 0.28, 0.2);                                              // ceiling / floor
    else room = warm * 0.55 * lampL;                                                                                         // side walls
    // furniture silhouette against the back wall, a lamp shade
    if (t == tb && hb < 0.9 && abs(ha - 2.5 - 3.0 * kind) < 0.9) room *= 0.35;
    if (t == tb && hb > 1.3 && hb < 2.0 && abs(ha - 5.5 + 2.0 * kind) < 0.4) room *= vec3(0.5, 0.45, 0.4);   // a picture
    // the person standing 1.1 m inside
    float tp = 0.75 / max(dd, 1e-4);
    if (tp < t) {
      float pa = (la + da * tp) - 3.9, pb = lb + db * tp;
      vec3 wc = vec3(xw ? pos.x : (a0 + 1.3), y0 + 1.95, xw ? (a0 + 1.3) : pos.z);
      for (int i = 0; i < ${MAXP}; i++) {
        if (i >= pN) break;
        if (int(pA[i].w + 0.5) != face || distance(pA[i].xyz, wc) > 0.3) continue;
        vec4 pc = person(i, pa, pb);
        if (pc.a > 0.5) { room = pc.rgb * mix(vec3(1.0), warm, 0.5) * 0.75; pid = i; }
      }
    }
    // curtains
    float cur = h3(cl.g.x, cl.g.y * 7 + fl, ci + 77);
    if (wx < 0.06 + 0.12 * cur || wx > 0.94 - 0.12 * cur) { room = (cur < 0.5 ? vec3(0.45, 0.12, 0.1) : vec3(0.5, 0.42, 0.3)) * warm * 0.55; pid = -1; }
    col = frame ? vec3(0.03) : room;
    // Christmas lights round some windows
    if (kind > 0.9 && frame) {
      float k = floor((wx + wy) * 14.0);
      col = vec3(h3(int(k), fl, 1) < 0.5 ? 1.0 : 0.2, h3(int(k), fl, 2) < 0.5 ? 0.9 : 0.15, h3(int(k), fl, 3) < 0.4 ? 0.9 : 0.1) * 1.4;
    }
    // glass sheen
    col += 0.03 * sky(reflect(rd, n));
  }
  return col;
}

// ---------------------------------------------------------------- streets, cars, lamps
float avX(float x){ return mod(x + 10.0, 80.0); }   // 0..20 is avenue, centre at 10
float stZ(float z){ return mod(z, 100.0); }          // 0..10 is a cross street

vec3 groundColor(vec3 p, out bool wet){
  float ax = avX(p.x), sz = stZ(p.z);
  bool onAve = ax < 20.0, onSt = sz < 10.0;
  bool side = (onAve && (ax < 3.0 || ax > 17.0) && !onSt) || (onSt && (sz < 2.0 || sz > 8.0) && !onAve);
  wet = !side;
  if (side) return vec3(0.06, 0.06, 0.065) * (0.8 + 0.2 * step(0.04, fract(p.x / 1.5)) * step(0.04, fract(p.z / 1.5)));
  vec3 c = vec3(0.018, 0.018, 0.02);
  // lane markings on the avenue
  if (onAve && !onSt) {
    float lx = ax - 10.0;
    if (abs(lx) < 0.12 && fract(p.z / 6.0) < 0.5) c = vec3(0.35, 0.28, 0.08);
    if (abs(abs(lx) - 3.5) < 0.08 && fract(p.z / 6.0) < 0.4) c = vec3(0.3);
  }
  if (onSt && !onAve && abs(sz - 5.0) < 0.1 && fract(p.x / 6.0) < 0.5) c = vec3(0.3, 0.25, 0.08);
  // crosswalk stripes at intersections
  if (onAve && onSt && (sz < 2.5 || sz > 7.5) && fract(ax / 1.2) < 0.5) c = vec3(0.28);
  return c;
}

// cars: lanes at ±1.75, ±5.25 from the avenue centre; one slot every 9 m
vec3 carsAndLamps(vec3 ro, vec3 rd, ivec2 cell, inout float tHit, inout vec3 glow, inout int kind){
  vec3 col = vec3(0);
  float cx0 = float(cell.x) * 10.0, cz0 = float(cell.y) * 10.0;
  // which avenue does this cell belong to? (avenue cells have ii in 0,1)
  float centre = floor((cx0 + 10.0) / 80.0) * 80.0;      // avenue centre x
  if (abs(cx0 + 5.0 - centre) > 10.0) return col;
  if (stZ(cz0) < 10.0) return col;                       // keep intersections clear
  for (int lane = 0; lane < 4; lane++) {
    float lx = centre + (float(lane) - 1.5) * 3.5;
    if (lx < cx0 || lx > cx0 + 10.0) continue;
    bool north = lane >= 2;                               // northbound: we see tail lights
    for (int s = 0; s < 2; s++) {
      float slot = floor(cz0 / 9.0) + float(s);
      float r = h3(int(lx), int(slot), 41);
      if (r > 0.62) continue;
      float z = slot * 9.0 + 2.0 + r * 2.0;
      if (z < cz0 - 4.5 || z > cz0 + 14.5) continue;
      vec3 c = vec3(lx, 0.0, z);
      vec3 n;
      // lower body plus a narrower, shorter cabin: reads as a car, not a crate
      vec2 tb = box(ro, rd, c + vec3(-0.9, 0.3, -2.3), c + vec3(0.9, 0.95, 2.3), n);
      vec3 n2; vec2 tc = box(ro, rd, c + vec3(-0.78, 0.95, -1.1), c + vec3(0.78, 1.42, 0.9), n2);
      if (tc.x < tc.y && tc.x > 0.0 && (tc.x < tb.x || !(tb.x < tb.y && tb.x > 0.0))) { tb = tc; n = n2; }
      bool taxi = r < 0.14;
      vec3 body = taxi ? vec3(0.55, 0.4, 0.05) : vec3(0.03 + 0.06 * r, 0.03, 0.035 + 0.05 * h3(int(slot), 3, 5));
      if (tb.x < tb.y && tb.x > 0.0 && tb.x < tHit) {
        tHit = tb.x; kind = 4;
        vec3 p = ro + rd * tb.x;
        col = body * (n.y > 0.5 ? 1.6 : 0.6) + (n.y > 0.5 ? 0.05 * sky(reflect(rd, n)) : vec3(0));
        if (p.y < 0.75 && p.y > 0.45 && abs(abs(p.x - lx) - 0.6) < 0.25 && abs(n.z) > 0.5)
          col = (n.z > 0.0) == north ? vec3(0.9, 0.95, 1.0) * 2.0 : vec3(1.0, 0.05, 0.03) * 1.6;
        if (p.y > 0.97 && n.y < 0.5) col = vec3(0.015) + 0.12 * sky(reflect(rd, n));   // glass all round the cabin
        if (n.y > 0.5 && p.y > 1.4 && taxi) col = abs(p.z - c.z + 0.1) < 0.25 && abs(p.x - lx) < 0.35 ? vec3(1.0, 0.85, 0.5) : col;   // taxi roof sign
        col *= 0.8 + 0.4 * smoothstep(0.3, 0.6, p.y);                       // darker sills
      }
      // light glow (headlights at +z for southbound; tail lights at -z end for northbound)
      for (int side = -1; side <= 1; side += 2) {
        vec3 L = c + vec3(float(side) * 0.6, 0.6, north ? -2.35 : 2.35);
        vec3 w = L - ro; float tl = dot(w, rd);
        if (tl < 0.0 || tl > tHit + 0.5) continue;
        float d2 = dot(w, w) - tl * tl;
        // core: small and bright; halo: wider, but the energy per lamp falls with distance,
        // so a hundred cars down the avenue read as a string of lights, not a wall of glare
        float s2 = 0.00003 * tl * tl + 0.004;
        vec3 lc = north ? vec3(1.0, 0.06, 0.03) : vec3(1.0, 0.93, 0.8);
        float fall = 60.0 / (60.0 + tl);
        glow += lc * (exp(-d2 / s2) * 1.4 + exp(-d2 / (s2 * 30.0)) * 0.05) * (north ? 0.6 : 0.8) * fall * fall * exp(-tl * 0.004);
      }
    }
  }
  // street lamps on both sidewalks every 30 m
  for (int sd = -1; sd <= 1; sd += 2) {
    float lx = centre + float(sd) * 8.6;
    if (lx < cx0 || lx > cx0 + 10.0) continue;
    float lz = floor(cz0 / 30.0) * 30.0 + 15.0;
    if (lz < cz0 || lz > cz0 + 10.0) continue;
    vec3 L = vec3(lx - float(sd) * 1.2, 8.2, lz);
    vec3 w = L - ro; float tl = dot(w, rd);
    if (tl > 0.0 && tl < tHit) {
      float d2 = dot(w, w) - tl * tl, s2 = 0.00004 * tl * tl + 0.01;
      float fall = 80.0 / (80.0 + tl);
      glow += vec3(1.0, 0.72, 0.42) * (exp(-d2 / s2) * 1.2 + exp(-d2 / (s2 * 60.0)) * 0.05) * fall * fall * exp(-tl * 0.004);
    }
    // pole
    vec3 n; vec2 tb = box(ro, rd, vec3(lx - 0.08, 0.0, lz - 0.08), vec3(lx + 0.08, 8.3, lz + 0.08), n);
    if (tb.x < tb.y && tb.x > 0.0 && tb.x < tHit) { tHit = tb.x; kind = 5; col = vec3(0.015); }
  }
  return col;
}

float lampLight(vec3 p){
  float centre = floor((p.x + 10.0) / 80.0) * 80.0;
  float l = 0.0;
  for (int sd = -1; sd <= 1; sd += 2) {
    float lx = centre + float(sd) * (8.6 - 1.2);
    float lz = floor((p.z - 15.0) / 30.0 + 0.5) * 30.0 + 15.0;
    for (int j = -1; j <= 1; j++) {
      vec3 L = vec3(lx, 8.2, lz + float(j) * 30.0);
      float d = distance(p, L);
      l += 40.0 / (d * d + 8.0);
    }
  }
  return l;
}

// ---------------------------------------------------------------- tracing
struct Hit { float t; vec3 n; int kind; Cell cl; vec3 col; };   // kind: 0 sky 1 wall 2 roof 3 ground 4 car 5 pole

Hit trace(vec3 ro, vec3 rd, float tmax, bool extras, inout vec3 glow){
  Hit h; h.t = tmax; h.kind = 0; h.n = vec3(0); h.col = vec3(0);
  float tg = rd.y < -1e-5 ? -ro.y / rd.y : 1e9;
  if (tg < h.t) { h.t = tg; h.kind = 3; h.n = vec3(0, 1, 0); }
  ivec2 c = ivec2(floor(ro.xz / 10.0));
  vec2 rdx = rd.xz;
  vec2 dd = abs(10.0 / (rdx + vec2(1e-9)));
  ivec2 st = ivec2(rdx.x >= 0.0 ? 1 : -1, rdx.y >= 0.0 ? 1 : -1);
  vec2 cellMin = vec2(c) * 10.0;
  vec2 sd = vec2(
    rdx.x >= 0.0 ? (cellMin.x + 10.0 - ro.x) / max(rdx.x, 1e-9) : (ro.x - cellMin.x) / max(-rdx.x, 1e-9),
    rdx.y >= 0.0 ? (cellMin.y + 10.0 - ro.z) / max(rdx.y, 1e-9) : (ro.z - cellMin.y) / max(-rdx.y, 1e-9));
  float tEnter = 0.0;
  for (int n = 0; n < 420; n++) {
    if (tEnter > h.t) break;
    Cell cl = cellAt(c.x, c.y);
    if (!cl.street) {
      vec3 nn;
      vec3 bmin = vec3(float(c.x) * 10.0, 0.0, float(c.y) * 10.0);
      vec2 tb = box(ro, rd, bmin, bmin + vec3(10.0, cl.h, 10.0), nn);
      if (tb.x < tb.y && tb.y > 0.0 && tb.x < h.t) {
        if (tb.x > 0.0) { h.t = tb.x; h.n = nn; h.kind = nn.y > 0.5 ? 2 : 1; h.cl = cl; break; }
      }
    } else if (extras) {
      int k = 0; float tt = h.t;
      vec3 cc = carsAndLamps(ro, rd, c, tt, glow, k);
      if (k > 0 && tt < h.t) { h.t = tt; h.kind = k; h.col = cc; }
    }
    tEnter = min(sd.x, sd.y);
    if (sd.x < sd.y) { sd.x += dd.x; c.x += st.x; } else { sd.y += dd.y; c.y += st.y; }
  }
  return h;
}

vec3 fogged(vec3 col, float t, vec3 rd){
  float f = 1.0 - exp(-t * uFogK);
  return mix(col, FOG + 0.25 * sky(rd), f);
}

// cheap colour for reflections: no interiors, no people
vec3 shadeSimple(vec3 ro, vec3 rd, Hit h){
  if (h.kind == 0) return sky(rd);
  vec3 p = ro + rd * h.t;
  if (h.kind == 1) { int pid; return fogged(shadeWall(p, h.n, h.cl, rd, false, h.t, pid), h.t, rd); }
  if (h.kind == 2) return fogged(vec3(0.02), h.t, rd);
  if (h.kind >= 4) return fogged(h.col, h.t, rd);
  bool wet; return fogged(groundColor(p, wet) * (0.4 + lampLight(p)), h.t, rd);
}

vec4 render(vec3 rd){
  vec3 ro = uEye;
  vec3 glow = vec3(0);
  // behind us: the dark room we are shooting from
  if (rd.x < -0.05 && uNoRoom == 0) {
    float l = 0.02 + 0.015 * smoothstep(-1.0, 0.3, rd.y);
    return vec4(vec3(l * 0.9, l * 0.85, l), -1.0);
  }
  Hit h = trace(ro, rd, 2500.0, true, glow);
  vec3 col; int pid = -1;
  vec3 p = ro + rd * h.t;
  if (h.kind == 0) col = sky(rd);
  else if (h.kind == 1) col = shadeWall(p, h.n, h.cl, rd, true, h.t, pid);
  else if (h.kind == 2) col = vec3(0.025, 0.024, 0.028) + 0.04 * sky(reflect(rd, h.n));   // roofs
  else if (h.kind >= 4) col = h.col;
  else {
    bool wet; vec3 g = groundColor(p, wet);
    float ll = lampLight(p);
    col = g * (0.35 + ll);
    if (wet) {
      // wet asphalt: a second traced ray, roughened by puddle noise, weighted by Fresnel
      vec2 q = p.xz * 0.35;
      vec3 nn = normalize(vec3((vnoise(q) - 0.5) * 0.05, 1.0, (vnoise(q + 17.0) - 0.5) * 0.25));
      float puddle = smoothstep(0.45, 0.7, vnoise(p.xz * 0.12));
      vec3 rr = reflect(rd, nn);
      vec3 g2 = vec3(0);
      Hit hr = trace(p + nn * 0.01, rr, 900.0, true, g2);
      vec3 refl = shadeSimple(p, rr, hr) + g2;
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-rd, nn), 0.0), 5.0);
      col = mix(col, refl, clamp(fres * 1.6 + puddle * 0.45, 0.0, 0.92));
    }
  }
  col = fogged(col, h.t, rd) + glow;
  return vec4(col, h.kind == 1 && pid >= 0 ? float(pid) : -1.0);
}

void main(){
  float lon = mix(uRegion.x, uRegion.y, vUv.x), lat = mix(uRegion.z, uRegion.w, vUv.y);
  float ph = radians(lon), th = radians(90.0 - lat);
  vec3 rd = normalize(vec3(cos(ph) * sin(th), cos(th), sin(ph) * sin(th)));
  vec4 r = render(rd);
  if (uPick == 1) {
    vec3 g = vec3(0);
    Hit h = trace(uEye, rd, 2500.0, true, g);
    gl_FragColor = vec4(r.a, rd.x < -0.05 ? 0.5 : h.t, float(h.kind), 1.0);
    return;
  }
  // gentle filmic curve and a cool night grade
  vec3 c = r.rgb;
  c = c / (1.0 + c * 0.6);
  c = pow(c, vec3(0.92, 0.95, 1.0));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- the world object
function uvPatchGeo(r, lon0, lonLen, lat0, lat1, seg = 24) {
  const g = new THREE.SphereGeometry(r, seg, seg, lon0 * D2R, lonLen * D2R, (90 - lat1) * D2R, (lat1 - lat0) * D2R);
  g.scale(-1, 1, 1);
  return g;
}

export class City3D {
  constructor(renderer, scene, cfg) {
    this.renderer = renderer; this.scene = scene; this.cfg = cfg;
    this.city = null;
    this.playerG = playerGroup();
    const arr = () => Array.from({ length: MAXP }, () => new THREE.Vector4());
    this.uniforms = {
      uRegion: { value: new THREE.Vector4(0, 360, -90, 90) }, uEye: { value: EYE.clone() },
      uPlayerG: { value: new THREE.Vector2(...this.playerG) }, uPick: { value: 0 }, uNoRoom: { value: 0 }, uFogK: { value: 0.0026 },
      pA: { value: arr() }, pB: { value: arr() }, pC: { value: arr() }, pD: { value: arr() }, pN: { value: 0 },
    };
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms, depthTest: false, depthWrite: false });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.quad);
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.pickRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RGBAFormat });
    this.pickBuf = new Float32Array(4);
    this.patches = [];
  }

  // Render a lon/lat window of the sphere into a render target (optionally in chunks)
  async renderRegion(rt, lon0, lon1, lat0, lat1, chunk = 0, onProgress, over = null) {
    const R = this.renderer, prev = R.getRenderTarget();
    this.uniforms.uRegion.value.set(lon0, lon1, lat0, lat1);
    if (!chunk) {
      R.setRenderTarget(rt); R.render(this.qscene, this.qcam);
    } else {
      const W = rt.width, H = rt.height;
      const n = Math.ceil(W / chunk) * Math.ceil(H / chunk);
      let i = 0;
      for (let y = 0; y < H; y += chunk) for (let x = 0; x < W; x += chunk) {
        // the game loop runs between chunks (and moves uRegion for the scope's focus patch),
        // so set everything per chunk and hand the renderer back before yielding
        this.uniforms.uRegion.value.set(lon0, lon1, lat0, lat1);
        rt.scissor.set(x, y, Math.min(chunk, W - x), Math.min(chunk, H - y)); rt.scissorTest = true;
        rt.viewport.set(0, 0, W, H);
        const u = this.uniforms, eye0 = over && u.uEye.value.clone(), room0 = u.uNoRoom.value, fog0 = u.uFogK.value;
        if (over) { u.uEye.value.copy(over.eye); u.uNoRoom.value = over.noRoom ? 1 : 0; u.uFogK.value = over.fog ?? fog0; }
        R.setRenderTarget(rt); R.render(this.qscene, this.qcam);
        if (over) { u.uEye.value.copy(eye0); u.uNoRoom.value = room0; u.uFogK.value = fog0; }
        rt.scissorTest = false; R.setRenderTarget(prev);
        onProgress?.(++i / n);
        await new Promise((r) => setTimeout(r, 0));   // let the browser breathe between chunks
      }
      rt.scissorTest = false;
    }
    R.setRenderTarget(prev);
  }

  async load(onProgress = () => {}) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    const W = Math.min(this.renderer.capabilities.maxTextureSize, this.cfg.baseWidth ?? (mobile ? 4096 : 8192));
    this.baseRT = new THREE.WebGLRenderTarget(W, W / 2, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace });
    this.baseRT.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.baseRT.texture.wrapS = THREE.RepeatWrapping;
    // first pass without people so they can be placed, then the real one happens in setPeople
    this.onProgress = onProgress;
    const geo = new THREE.SphereGeometry(RADIUS, 192, 96); geo.scale(-1, 1, 1);
    this.base = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.baseRT.texture, depthWrite: false }));
    this.base.renderOrder = -3;
    this.scene.add(this.base);
    this.basePPD = W / 360;
  }

  // Render the whole 360 into a fresh target and return it as a canvas (equirect, top row = up)
  // Trace the full 360 from any eye into a render target (equirect, v up). Used for the
  // little-planet opening shot (from high above the avenue) and for exporting images.
  async renderPanorama(W, { room = false, eye = new THREE.Vector3(0, EYE.y, EYE.z), mipmaps = false, fog } = {}) {
    const H = W / 2;
    const rt = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: mipmaps,
      minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.wrapS = THREE.RepeatWrapping;
    // eye and room are swapped in per chunk only, so the game's own patches stay correct meanwhile
    await this.renderRegion(rt, 0, 360, -90, 90, 1024, null, { eye, noRoom: !room, fog });
    return rt;
  }

  // eye: where to stand. Default hovers over the middle of the avenue so the full circle is
  // city, not the wall the sniper leans out of.
  async exportPanorama(W = 8192, opts = {}) {
    const R = this.renderer, H = W / 2;
    const rt = await this.renderPanorama(W, opts);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const strip = 256, buf = new Uint8Array(W * strip * 4), img = g.createImageData(W, strip);
    for (let y = 0; y < H; y += strip) {
      R.readRenderTargetPixels(rt, 0, y, W, strip, buf);
      for (let r = 0; r < strip; r++) img.data.set(buf.subarray((strip - 1 - r) * W * 4, (strip - r) * W * 4), r * W * 4);
      g.putImageData(img, 0, H - y - strip);
    }
    rt.dispose();
    return c;
  }

  async bake() {
    await this.renderRegion(this.baseRT, 0, 360, -90, 90, 1024, (k) => this.onProgress(0.1 + 0.85 * k));
  }

  setPeople(list) {
    const u = this.uniforms;
    list.forEach((p, i) => {
      u.pA.value[i].set(p.pos.x, p.pos.y, p.pos.z, p.face);
      u.pB.value[i].set(...p.jacketRgb, p.fall ?? 0);
      u.pC.value[i].set(...p.skinRgb, p.hat === 'santa' ? 1 : p.hat === 'beanie' ? 2 : 0);
      u.pD.value[i].set(p.offset, ...p.hairRgb);
    });
    u.pN.value = list.length;
  }
  setFall(i, f) { this.uniforms.pB.value[i].w = f; }

  // One pixel: who/what is along this direction, and how far?
  pick(dir) {
    const lon = (Math.atan2(dir.z, dir.x) / D2R + 360) % 360, lat = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1)) / D2R;
    const e = 1e-4;
    this.uniforms.uPick.value = 1;
    const R = this.renderer, prev = R.getRenderTarget();
    this.uniforms.uRegion.value.set(lon - e, lon + e, lat - e, lat + e);
    R.setRenderTarget(this.pickRT); R.render(this.qscene, this.qcam);
    R.readRenderTargetPixels(this.pickRT, 0, 0, 1, 1, this.pickBuf);
    R.setRenderTarget(prev);
    this.uniforms.uPick.value = 0;
    const [pid, dist, kind] = this.pickBuf;
    return { pid: Math.round(pid), dist, kind: Math.round(kind) };
  }

  // A sharp patch of the sphere, re-traced at screen resolution (scope zoom, live animations)
  makePatch(order = -1) {
    const rt = new THREE.WebGLRenderTarget(4, 4, { colorSpace: THREE.SRGBColorSpace });
    const mesh = new THREE.Mesh(uvPatchGeo(RADIUS * 0.99, 0, 1, 0, 1, 2), new THREE.MeshBasicMaterial({ map: rt.texture, depthWrite: false }));
    mesh.renderOrder = order; mesh.visible = false;
    this.scene.add(mesh);
    return { rt, mesh, key: '' };
  }
  async drawPatch(P, lon0, lonLen, lat0, lat1, W, H, radius = RADIUS * 0.99) {
    if (P.rt.width !== W || P.rt.height !== H) P.rt.setSize(W, H);
    await this.renderRegion(P.rt, lon0, lon0 + lonLen, lat0, lat1);
    P.mesh.geometry.dispose();
    P.mesh.geometry = uvPatchGeo(radius, lon0, lonLen, lat0, lat1, 24);
    P.mesh.visible = true;
  }

  // The scope's sharp patch. To keep panning smooth it is (1) bigger than the view and snapped
  // to a grid, so small moves reuse it, and (2) traced in tiles into a back buffer over several
  // frames, then swapped in, so no single frame pays for a full screen-resolution trace.
  updateFocus(lon, lat, vfov, aspect, screenH) {
    this.lastFocusArgs = [lon, lat, vfov, aspect, screenH];
    if (!this.focusA) { this.focusA = this.makePatch(-1); this.focusB = this.makePatch(-1); }
    const ppdNeeded = screenH / vfov;
    if (ppdNeeded < this.basePPD * 1.4) { this.focusA.mesh.visible = false; this.focusA.key = ''; this.focusA.box = null; return; }
    const viewH = vfov * 0.5, viewW = Math.min(170, (viewH * aspect) / Math.max(0.3, Math.cos(lat * D2R)));
    const A = this.focusA;
    // still inside the current patch at a matching sharpness? keep it
    if (A.box && A.box.dirty === this.dirty && A.box.ppd >= ppdNeeded * 0.8 && A.box.ppd <= ppdNeeded * 1.6 &&
        lon - viewW >= A.box.lon0 && lon + viewW <= A.box.lon1 && lat - viewH >= A.box.lat0 && lat + viewH <= A.box.lat1) return;
    if (this.focusBusy) { this.focusPending = true; return; }
    const step = Math.max(0.05, viewH * 0.5);
    const halfH = Math.min(40, viewH * 1.6), halfW = Math.min(170, viewW * 1.6);
    const clon = Math.round(lon / step) * step, clat = Math.round(lat / step) * step;
    const lat0 = Math.max(-85, clat - halfH), lat1 = Math.min(85, clat + halfH);
    const ppd = Math.min(ppdNeeded * 1.05, 2048 / (halfW * 2), 2048 / (lat1 - lat0));
    const box = { lon0: clon - halfW, lon1: clon + halfW, lat0, lat1, ppd, dirty: this.dirty };
    const B = this.focusB;
    this.focusBusy = true;
    const W = Math.round(halfW * 2 * ppd), H = Math.round((lat1 - lat0) * ppd);
    if (B.rt.width !== W || B.rt.height !== H) B.rt.setSize(W, H);
    this.renderRegion(B.rt, box.lon0, box.lon1, lat0, lat1, 384).then(() => {
      B.mesh.geometry.dispose();
      B.mesh.geometry = uvPatchGeo(RADIUS * 0.99, box.lon0, halfW * 2, lat0, lat1, 24);
      B.mesh.visible = true; A.mesh.visible = false;
      B.box = box; this.focusA = B; this.focusB = A;
      this.focusBusy = false;
      if (this.focusPending) { this.focusPending = false; this.lastFocusArgs && this.updateFocus(...this.lastFocusArgs); }
    });
  }
  invalidate() { this.dirty = (this.dirty || 0) + 1; }
  update() {}
}
