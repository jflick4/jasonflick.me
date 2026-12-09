// The formula layer: what the scope shows once the photograph runs out of pixels.
//
// The photo is a finite sample of the sphere. Past its native resolution (and past the AI
// upscaled tiles), sampling it only gives blur. But the windows are not pixels: they are
// metadata, four corner directions each, i.e. one 3×3 homography A per window. So once the
// screen has ~3 pixels per photo texel, the scope stops trusting the photo for the windows near
// the crosshair and *evaluates* them instead, per screen pixel:
//
//   screen pixel ──C──▶ ray ──A⁻¹──▶ (s,t) on the window ──×size──▶ metres on the glass
//
// C·A⁻¹ is built on the CPU in double precision, relative to the screen centre, so the shader
// only ever sees small, well-conditioned numbers. Everything drawn from (s,t) is a formula of
// position: an anodised frame with bevels, the office behind the glass (interior mapping), the
// person (silhouette treated as a distance field so its edge stays a sharp line at any zoom),
// fabric weave, fibres, concrete aggregate. Detail octaves are chosen from the pixel size, so a
// new octave always fades in just as the last one would have gone flat. No textures are
// generated or stored: cost is per screen pixel, not per unit of world.
//
// The Spiral Window is the extreme case: one window whose glass carries a nautilus (a golden
// logarithmic spiral, r = a·φ^(2θ/π)). In log-polar coordinates it is periodic: scaling by φ⁴
// maps it exactly onto itself, so it has detail at every scale. Its matrix is built relative to
// the spiral's eye, so precision is relative too and the zoom goes on to ~10⁹×.
import * as THREE from 'three';
import { lonLatToDir, dirToLonLat } from './world.js';
import { personGLSL } from './pointPeople.js';

const N = 6;                  // windows evaluated per frame (the ones nearest the crosshair)

const vert = /* glsl */`void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const frag = /* glsl */`
#define N ${N}
uniform int uN, uSpiral;
uniform mat3 uM[N];            // (pixel offset from screen centre, 1) -> homogeneous (s, t, w) on window i
uniform mat3 uC;               // (pixel offset, 1) -> world ray (unnormalised)
uniform vec2 uCenter, uEye;    // screen centre (drawing-buffer px); spiral eye in (s,t) of slot 0
uniform vec4 uWin[N];          // metres wide, metres high, seed, light
uniform vec4 uWin2[N];         // monitors left on, person flash, 0, 0
uniform vec3 uEx[N], uEy[N], uEz[N], uWarm[N];
uniform vec4 uBox[N];          // the person in this window: s0, t0, width, height in (s,t); width 0 = nobody
uniform vec4 uPer[N];          // frame, frames, tilt, fade
uniform sampler2D uS0, uS1, uS2, uS3, uS4, uS5, uPano;
uniform float uK, uTime, uDebug;
uniform vec4 uPt[N], uPt2[N];    // a point person in this window: (on, x, bits, seed), (fall start or -1, fade, lift, 0)
${personGLSL}

float h21(vec2 p){ p = mod(p, 289.0); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
// Detail at every scale: 5 octaves of noise centred on the pixel size px (metres per pixel).
// The coarsest and finest octaves fade in and out with the fractional part of log2(px), so
// zooming never pops and never runs out: there is always an octave just above pixel size.
float detail(vec2 m, float px){
  float l = -log2(px * 3.0), k0 = floor(l) - 4.0, fr = fract(l), s = 0.0, wsum = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = k0 + float(i), w = 1.0;
    if (i == 0) w = 1.0 - fr; if (i == 4) w = fr;
    float f = exp2(k);
    s += w * (vnoise(m * f + k * 17.31) - 0.5); wsum += w;
  }
  return s / wsum;
}
vec4 spr(int i, vec2 uv){
  if (i == 0) return textureLod(uS0, uv, 0.0); if (i == 1) return textureLod(uS1, uv, 0.0);
  if (i == 2) return textureLod(uS2, uv, 0.0); if (i == 3) return textureLod(uS3, uv, 0.0);
  if (i == 4) return textureLod(uS4, uv, 0.0); return textureLod(uS5, uv, 0.0);
}
float pool(vec2 xz){ vec2 c = cos(6.2831853 * (xz - vec2(0.3, 0.6)) / 2.4); return (0.55 + 0.45 * c.x) * (0.55 + 0.45 * c.y); }

// The office behind the glass (same room as js/windowPeople.js, without the photo in it)
vec3 room(vec3 p, vec3 r, vec2 win, float seed, vec3 warm, float light, float screens, float px){
  float floorY = win.y + 0.9, ceilY = -0.35, depth = 5.5 + 2.0 * fract(seed * 7.1);
  float xl = -1.6 - 2.0 * fract(seed * 3.3), xr = win.x + 1.6 + 2.0 * fract(seed * 5.7);
  float tz = (depth - p.z) / r.z;
  float ty = r.y > 0.0 ? (floorY - p.y) / r.y : (ceilY - p.y) / r.y;
  float tx = r.x > 0.0 ? (xr - p.x) / r.x : (xl - p.x) / r.x;
  float t = min(tz, min(ty, tx)); int surf = t == tz ? 0 : t == ty ? (r.y > 0.0 ? 1 : 2) : 3;
  float deskY = floorY - 0.74, glow = 0.0; vec3 glowC = vec3(0.55, 0.72, 1.0);
  float off = fract(seed * 11.3) * 1.7;
  for (int k = 0; k < 2; k++) {
    float z0 = 1.3 + float(k) * 2.4, z1 = z0 + 0.8;
    float tm = (z1 - 0.15 - p.z) / r.z;
    if (tm > 0.0 && tm < t) { vec3 h = p + r * tm; float cx = mod(h.x + off, 1.7);
      if (h.y > deskY - 0.46 && h.y < deskY - 0.04 && cx > 0.5 && cx < 1.08) {
        t = tm; surf = 5;
        float id = h21(vec2(floor((h.x + off) / 1.7), float(k) + seed));
        glow = step(0.45, id) * (0.8 + 0.2 * sin(uTime * (3.0 + id * 5.0) + id * 40.0));
        glowC = mix(vec3(0.55, 0.72, 1.0), vec3(0.95, 0.97, 1.0), fract(id * 13.0));
        // pixels on the screen: a 0.25 mm RGB grid, only once you can see it
        vec2 sp = vec2(h.x, h.y) / 0.00025; float pxk = smoothstep(1.2, 0.4, px / 0.00025);
        glowC *= mix(vec3(1.0), 0.35 + 1.3 * vec3(step(fract(sp.x), 0.33), step(0.33, fract(sp.x)) * step(fract(sp.x), 0.66), step(0.66, fract(sp.x))) * step(0.15, fract(sp.y)), pxk);
      } }
    if (r.y > 0.0) { float td = (deskY - p.y) / r.y;
      if (td > 0.0 && td < t) { vec3 h = p + r * td;
        if (h.z > z0 && h.z < z1 && mod(h.x + off, 1.7) < 1.55) { t = td; surf = 4; } } }
  }
  vec3 h = p + r * t;
  // pixel footprint grows with distance into the room (the ray spreads); detail follows it
  float pxh = px * (1.0 + t * 0.15);
  vec2 sm = surf == 1 || surf == 2 || surf == 4 ? h.xz : surf == 0 ? h.xy : h.zy;
  float n = 0.5 + 0.8 * detail(sm, pxh);
  vec3 base; float lit;
  if (surf == 1)      { base = vec3(0.16, 0.17, 0.19) * (0.8 + 0.4 * n);   // carpet tiles: 0.5 m squares, tufts
                        base *= 0.93 + 0.07 * step(0.5, fract((floor(h.x / 0.5) + floor(h.z / 0.5)) * 0.5));
                        lit = pool(h.xz); }
  else if (surf == 2) { vec2 g = mod(h.xz - vec2(0.0, 0.3), 2.4); float panel = step(g.x, 0.6) * step(g.y, 1.2);
                        base = vec3(0.32) * (0.9 + 0.2 * n) + panel * vec3(2.4); lit = 0.4; }
  else if (surf == 4) { base = mix(vec3(0.52, 0.48, 0.42), vec3(0.62, 0.6, 0.57), step(0.5, fract(seed * 2.9))) * (0.88 + 0.24 * n); lit = pool(h.xz) * 1.15; }
  else if (surf == 5) { base = vec3(0.04); lit = 0.5; }
  else { base = vec3(0.6, 0.58, 0.54) * (0.9 + 0.2 * n);
    if (surf == 0) { float dx = mod(h.x + fract(seed * 5.1) * 6.0, 6.0); if (dx < 1.0 && h.y > floorY - 2.1) base *= 0.35; }
    if (h.y > floorY - 0.1) base *= 0.5;
    lit = 0.35 + 0.65 * pool(vec2(h.x, min(h.z, depth - 0.6))) * smoothstep(-0.5, 1.5, h.y - ceilY); }
  float fall = 1.0 / (1.0 + 0.06 * t);
  vec3 on = warm * base * (0.12 + 0.88 * lit) * fall * 0.45;
  vec3 off2 = base * vec3(0.16, 0.19, 0.26) * 0.22 * fall;          // dark office: only dusk through the glass
  return mix(off2, on, light) + glowC * glow * 0.55 * mix(screens, 0.6, light);
}

// The nautilus: golden logarithmic spiral. u counts whorls, w counts chambers; both are linear
// in (log r, θ), and scaling by φ⁴ adds exactly 1 to u and 3 to w, so the picture repeats forever.
vec3 nautilus(vec2 v, float px){
  float r = max(length(v), 1e-30), rho = log(r), th = atan(v.y, v.x) + uTime * 0.12;   // turning = zooming, for a log spiral
  const float b = 0.30634896;                      // ln φ / (π/2): r grows by φ every quarter turn
  const float TB = 6.2831853 * b;
  float u = (rho - b * th) / TB;
  float w = th * 9.0 / 6.2831853 + rho * 3.0 / TB;
  float pr = px / r;                               // pixel size in log-polar units
  float pu = pr * (1.0 + b) / TB, pw = pr * (9.0 / 6.2831853 + 3.0 / TB);
  float fu = fract(u), fw = fract(w);
  float wall = 1.0 - smoothstep(0.0, max(pu * 1.5, 0.035), min(fu, 1.0 - fu));
  float sept = (1.0 - smoothstep(0.0, max(pw * 1.5, 0.03), min(fw, 1.0 - fw))) * smoothstep(0.08, 0.2, fu) * smoothstep(0.08, 0.2, 1.0 - fu);
  vec3 nacre = 0.6 + 0.4 * cos(6.2831853 * (fu * 0.55 + fw * 0.12 + vec3(0.0, 0.33, 0.67)));
  // a real nautilus: cream shell with brown flame stripes on the outer part of each whorl, pearly inside
  vec3 shell = mix(vec3(0.95, 0.9, 0.8), vec3(0.88, 0.8, 0.66), fu) * (0.6 + 0.4 * fu);
  float flame = smoothstep(0.45, 0.55, fract(w * 0.5 + 0.25 * sin(6.2831853 * fu))) * smoothstep(0.35, 0.75, fu) * (1.0 - smoothstep(0.08, 0.3, pw));
  shell = mix(shell, vec3(0.52, 0.27, 0.12), flame * 0.75);
  vec3 col = mix(shell, nacre * vec3(1.0, 0.95, 0.9), 0.15 * (1.0 - fu));
  col = mix(col, vec3(0.28, 0.14, 0.06), max(wall, sept * 0.8));
  // too many whorls in one pixel: show their average instead of noise (so the eye looks like an eye)
  float avg = smoothstep(0.18, 0.5, pu);
  return mix(col, vec3(0.78, 0.66, 0.5), avg);
}

void main(){
  vec2 d0 = gl_FragCoord.xy - uCenter;
  vec4 outc = vec4(0.0);
  int hit = -1; vec2 st = vec2(0.0), pxv = vec2(0.0), rel = vec2(0.0); vec3 hom;
  float facA = 0.0;
  for (int i = 0; i < N; i++) {
    if (i >= uN) break;
    hom = uM[i] * vec3(d0, 1.0);
    if (hom.z <= 0.0) continue;
    vec2 q = hom.xy / hom.z;
    vec3 hx = uM[i] * vec3(d0 + vec2(1.0, 0.0), 1.0), hy = uM[i] * vec3(d0 + vec2(0.0, 1.0), 1.0);
    vec2 dx = hx.xy / hx.z - q, dy = hy.xy / hy.z - q;
    vec2 wsz = uWin[i].xy;
    vec2 s = q + (i == 0 && uSpiral == 1 ? uEye : vec2(0.0));
    if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0) {
      hit = i; st = s; rel = q * wsz; pxv = vec2(length(dx * wsz), length(dy * wsz)); break;
    }
    // facade around the window: concrete, with joints on the window head and sill lines
    if (facA == 0.0 && s.x > -0.9 && s.x < 1.9 && s.y > -0.7 && s.y < 1.7) {
      vec2 m = s * wsz; float px = max(length(dx * wsz), length(dy * wsz));
      float jy = min(abs(s.y), abs(s.y - 1.0)) * wsz.y, jx = min(abs(s.x + 0.22), abs(s.x - 1.22)) * wsz.x;
      float joint = (1.0 - smoothstep(0.004, 0.004 + 1.5 * px, jy)) + (1.0 - smoothstep(0.004, 0.004 + 1.5 * px, jx)) * step(0.0, s.y) * step(s.y, 1.0);
      float g = detail(m, px);
      facA = clamp(0.16 * abs(g) * 2.0 + 0.3 * min(joint, 1.0), 0.0, 0.6) * uK;
      facA *= smoothstep(1.9, 1.5, s.x) * smoothstep(-0.9, -0.5, s.x) * smoothstep(1.7, 1.3, s.y) * smoothstep(-0.7, -0.3, s.y);
    }
  }
  if (hit < 0) {
    if (facA <= 0.0) discard;
    gl_FragColor = vec4(uDebug > 0.5 ? vec3(0.0, 0.25, 0.3) : vec3(0.0), uDebug > 0.5 ? max(facA, 0.25 * uK) : facA);
    #include <colorspace_fragment>
    return;
  }
  // ---- inside window 'hit': everything below is a function of (s,t)
  int i = hit;
  vec2 W = uWin[i].xy; float seed = uWin[i].z, light = uWin[i].w, px = max(pxv.x, pxv.y);
  vec2 m = st * W;                                     // metres on the glass, x right, y down
  vec3 ray = normalize(uC * vec3(d0, 1.0));
  vec3 r = vec3(dot(ray, uEx[i]), dot(ray, uEy[i]), max(dot(ray, uEz[i]), 1e-3));
  vec3 col = room(vec3(m, 0.0), r, W, seed, uWarm[i], light, uWin2[i].x, px);
  // the person behind the glass, from the same box the game uses for hits
  vec4 B = uBox[i];
  if (B.z > 0.0) {
    vec2 q = vec2((st.x - B.x) / B.z, (st.y - B.y) / B.w);
    float tl = uPer[i].z; vec2 pv = vec2(0.5, 1.0), dd = q - pv; float sn = sin(tl), cs = cos(tl);
    q = pv + vec2(cs*dd.x - sn*dd.y, sn*dd.x + cs*dd.y);
    if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
      float fr = uPer[i].x, frs = uPer[i].y;
      vec2 suv = vec2((fr + clamp(q.x, 0.004, 0.996)) / frs, 1.0 - q.y);
      vec4 sp = spr(i, suv);
      // silhouette as a distance field: the bilinear alpha's 0.5 contour, cut with a pixel-wide
      // ramp in metres. Upscale it 10,000× and it is still a clean line, not a blur.
      float spPx = px / (B.w * W.y) * 320.0;          // sprite texels per screen pixel
      float a = smoothstep(0.5 - 0.5 * max(spPx, 0.04), 0.5 + 0.5 * max(spPx, 0.04), sp.a);
      if (a > 0.0) {
        vec2 pm = q * vec2(0.56, 1.12);                 // metres on the person
        // cloth: a plain weave of 1.1 mm threads (over-under checker, each thread a rounded
        // profile), fibres along the threads below that, then the generic octaves forever
        vec2 th = pm / 0.0011, ci = floor(th), cf = fract(th);
        float over = mod(ci.x + ci.y, 2.0);
        float prof = over > 0.5 ? sin(3.14159 * cf.y) : sin(3.14159 * cf.x);           // thread cross-section
        float along = over > 0.5 ? cf.x : cf.y;
        float weave = (0.55 + 0.45 * prof) * (0.8 + 0.2 * sin(3.14159 * along)) - 0.62;
        weave *= 1.0 - smoothstep(0.00025, 0.0007, px);                                  // fades to its average when threads go sub-pixel
        vec2 fd = over > 0.5 ? vec2(pm.x * 0.15, pm.y * 3.0) : vec2(pm.x * 3.0, pm.y * 0.15);
        float fib = detail(px < 0.0004 ? fd : pm, px);
        vec3 pc = sp.rgb;
        float body = smoothstep(0.2, 0.26, q.y);                                         // below the head: clothes
        pc *= 1.0 + body * 0.8 * weave + mix(0.3, 0.75, body) * fib;
        pc *= mix(vec3(0.2, 0.23, 0.3), uWarm[i] * 0.95, max(light, 0.15)) * vec3(0.86, 0.9, 0.95);
        pc = mix(pc, vec3(dot(pc, vec3(0.3, 0.59, 0.11))), 0.12);
        pc = mix(pc, vec3(1.0, 0.95, 0.85), uWin2[i].y);
        col = mix(col, pc, a * uPer[i].w);
      }
    }
  }
  // a point person (js/pointPeople.js): the same formula, now in exact metres
  if (uPt[i].x > 0.5) {
    vec2 q = vec2(m.x - uPt[i].y, (W.y - m.y) - uPt2[i].z);
    float fall = uPt2[i].x >= 0.0 ? uTime - uPt2[i].x : 0.0;
    vec4 pp = ppPerson(q, int(uPt[i].z), uPt[i].w, uTime, px, fall);
    vec3 pc = pp.rgb * mix(vec3(0.24, 0.27, 0.34), vec3(1.0, 0.9, 0.78), light) * vec3(0.86, 0.9, 0.95);
    col = mix(col, pc, pp.a * uPt2[i].y);
  }
  // glass: the photo's own colour here (blurred: it is only the low frequencies now), as a
  // reflection, stronger when the room is dark, plus a soft sky streak across the pane
  vec3 dir = ray; float lon = atan(dir.z, dir.x), lat = asin(clamp(dir.y, -1.0, 1.0));
  vec3 P = textureLod(uPano, vec2(fract(lon / 6.2831853), lat / 3.1415927 + 0.5), 3.0).rgb;
  float streak = smoothstep(0.35, 0.0, abs(st.x * 0.6 - st.y * 0.4 - 0.05)) * 0.08 + smoothstep(0.2, 0.0, abs(st.x * 0.6 - st.y * 0.4 - 0.45)) * 0.05;
  float refl = 0.18 + 0.35 * (1.0 - light);
  col = mix(col, P, refl) + streak * (0.5 + P);
  // the Spiral Window: a nautilus on the glass, lit from behind
  if (i == 0 && uSpiral == 1) {
    vec2 v = rel;                                     // metres from the eye, eye-relative from the CPU: precise at any zoom
    float R = 0.46 * min(W.x, W.y), rr = length(v);
    float disc = 1.0 - smoothstep(R - px, R + px, rr);
    vec3 n = nautilus(vec2(v.x, -v.y), px) * 1.25;
    float ring = (1.0 - smoothstep(0.006, 0.006 + 1.5 * px, abs(rr - R - 0.008)));
    col = mix(col, n, disc);
    col = mix(col, vec3(1.0, 0.82, 0.4), ring);
    col += vec3(1.0, 0.75, 0.35) * 0.06 * smoothstep(R * 1.6, R, rr) * (1.0 - disc);
  }
  // window frame: 45 mm anodised aluminium with a bevel highlight; a mullion on wide windows
  float e = min(min(m.x, W.x - m.x), min(m.y, W.y - m.y));
  float fw = 0.045;
  float mul = W.x > 1.5 ? abs(m.x - W.x * 0.5) : 1e3;
  float fe = min(e, mul + fw - 0.025);
  float frame = 1.0 - smoothstep(fw - px, fw + px, fe);
  float bevel = (1.0 - smoothstep(0.0, 1.5 * px + 0.0015, abs(fe - fw + 0.004))) * frame;
  vec3 fcol = vec3(0.12, 0.12, 0.13) * (1.0 + 0.5 * detail(m * vec2(1.0, 6.0), px)) + vec3(0.22, 0.21, 0.2) * bevel;
  col = mix(col, fcol + P * 0.25, frame);
  float alpha = (i == 0 && uSpiral == 1) ? max(uK, 1.0) : uK;
  if (uDebug > 0.5) { col = mix(col, vec3(0.1, 0.9, 1.0), 0.18); float ed = min(min(st.x, 1.0 - st.x), min(st.y, 1.0 - st.y)); col = mix(col, vec3(0.2, 1.0, 1.0), 1.0 - smoothstep(0.0, 2.0 * max(pxv.x, pxv.y) / W.x, ed)); }
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
  #include <colorspace_fragment>
}`;

export class FormulaLayer {
  constructor(scene, world, people, { spiral = true } = {}) {
    this.world = world; this.people = people;
    this.enabled = !location.hash.includes('noformula');
    this.debug = location.hash.includes('formula');
    this.k = 0; this.count = 0; this.spiralOn = false; this.spiralSeen = false; this.deepAllowed = false; this.deepMin = 1;
    const black = new THREE.DataTexture(new Uint8Array(4), 1, 1); black.needsUpdate = true;
    this.u = {
      uN: { value: 0 }, uSpiral: { value: 0 },
      uM: { value: Array.from({ length: N }, () => new THREE.Matrix3()) }, uC: { value: new THREE.Matrix3() },
      uCenter: { value: new THREE.Vector2() }, uEye: { value: new THREE.Vector2() },
      uWin: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uWin2: { value: Array.from({ length: N }, () => new THREE.Vector4()) },
      uEx: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uEy: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
      uEz: { value: Array.from({ length: N }, () => new THREE.Vector3()) }, uWarm: { value: Array.from({ length: N }, () => new THREE.Vector3()) },
      uBox: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uPt: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uPt2: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uPer: { value: Array.from({ length: N }, () => new THREE.Vector4()) },
      uPano: { value: world.sources[0].tex }, uK: { value: 0 }, uTime: { value: 0 }, uDebug: { value: 0 },
    };
    for (let i = 0; i < N; i++) this.u['uS' + i] = { value: black };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.u, vertexShader: vert, fragmentShader: frag, transparent: true, depthTest: false, depthWrite: false,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;      // over the rooms and people, under hit effects
    scene.add(this.mesh);
    // window centres and angular radii, for picking the few the scope can see
    this.W = people.win.map((w) => {
      const c = new THREE.Vector3(0.5, 0.5, 1).applyMatrix3(w.A).normalize();
      const corner = new THREE.Vector3(0, 0, 1).applyMatrix3(w.A).normalize();
      return { w, c, rad: c.angleTo(corner) };
    });
    // the Spiral Window: a fixed window on the office block, a little right of where you start
    if (spiral) {
      let best = null, bd = 1e9; const target = lonLatToDir(231, -37);
      for (const q of this.W) { const a = q.c.angleTo(target); if (a < bd && q.w.wM > 1.0) { bd = a; best = q; } }
      this.spiral = best;
      if (best) { const { lon, lat } = dirToLonLat(best.c); this.spiralLonLat = { lon, lat }; }
    }
    this._v = new THREE.Vector3(); this._m = new THREE.Matrix3(); this._C = new THREE.Matrix3();
  }

  // pixel offset (drawing-buffer px from the screen centre) -> world ray, from the camera itself
  cameraMatrix(camera, Hpx) {
    camera.updateMatrixWorld();
    const e = camera.matrixWorld.elements, k = Math.tan(camera.fov * Math.PI / 360) / (Hpx / 2);
    // columns: right·k, up·k, forward
    return this._C.set(e[0] * k, e[4] * k, -e[8], e[1] * k, e[5] * k, -e[9], e[2] * k, e[6] * k, -e[10]);
  }

  // How far the scope may zoom here: deep where there is a window to evaluate, the photo's own
  // limit elsewhere (main.js blends this into controls.minFov)
  zoomLimit(aim, photoMin) {
    if (!this.enabled) return photoMin;
    if (this.spiral && this.inside(this.spiral.w, aim)) return 1e-9;
    for (const q of this.W) if (q.c.angleTo(aim) < q.rad * 2.2) return 0.003;
    return photoMin;
  }
  inside(w, d) { const v = d.clone().applyMatrix3(w.Ainv); if (v.z <= 0) return false; const s = v.x / v.z, t = v.y / v.z; return s > 0 && s < 1 && t > 0 && t < 1; }
  // (s, t) of a direction on a window, in double precision
  st(w, d) { const v = d.clone().applyMatrix3(w.Ainv); return { s: v.x / v.z, t: v.y / v.z }; }

  update({ camera, Hpx, Wpx, fov, aim, nativeRatio, time, xr }) {
    const u = this.u;
    u.uTime.value = time; u.uDebug.value = this.debug ? 1 : 0;
    if (!this.enabled || xr) { this.mesh.visible = false; this.k = 0; this.count = 0; this.spiralOn = false; return; }
    // the formula fades in from 2.2 to 4.5 screen pixels per photo texel
    const k = THREE.MathUtils.smoothstep(nativeRatio, 2.2, 4.5);
    this.k = k; u.uK.value = k;
    const C = this.cameraMatrix(camera, Hpx);
    u.uC.value.copy(C); u.uCenter.value.set(Wpx / 2, Hpx / 2);
    const half = Math.atan(Math.tan(fov * Math.PI / 360) * Math.hypot(1, Wpx / Hpx));   // half the screen diagonal, radians
    const slots = [];
    // slot 0: the Spiral Window whenever it is on screen, at any zoom
    const sp = this.spiral;
    this.spiralOn = !!sp && sp.c.angleTo(aim) < half + sp.rad;
    if (this.spiralOn) slots.push(sp);
    if (k > 0.001) {
      const near = [];
      for (const q of this.W) { if (q === sp) continue; const a = q.c.angleTo(aim) - q.rad; if (a < half) near.push([a, q]); }
      near.sort((a, b) => a[0] - b[0]);
      for (const [, q] of near) { if (slots.length >= N) break; slots.push(q); }
    }
    u.uSpiral.value = this.spiralOn ? 1 : 0;
    this.count = slots.length - (this.spiralOn ? 1 : 0);
    u.uN.value = slots.length;
    this.mesh.visible = slots.length > 0;
    if (!slots.length) return;
    // who is standing in which window right now (the people's own uniforms are the truth)
    const inWin = new Map();
    for (const p of this.people.list) for (const m of p.meshes) if (m.mesh.visible) inWin.set(m.wi, m);
    slots.forEach((q, i) => {
      const w = q.w, M = this._m.copy(w.Ainv).multiply(C), e = M.elements;
      if (i === 0 && this.spiralOn) {
        // relative to the spiral's eye (window centre), in doubles: row0 -= sE·row2, row1 -= tE·row2
        const sE = 0.5, tE = 0.5;
        for (const c of [0, 3, 6]) { e[c] -= sE * e[c + 2]; e[c + 1] -= tE * e[c + 2]; }
        u.uEye.value.set(sE, tE);
      }
      u.uM.value[i].copy(M);
      u.uWin.value[i].set(w.wM, w.hM, w.mat.uniforms.uSeed.value, w.shown ?? w.light);
      u.uEx.value[i].copy(w.mat.uniforms.uEx.value); u.uEy.value[i].copy(w.mat.uniforms.uEy.value); u.uEz.value[i].copy(w.mat.uniforms.uEz.value);
      const c = w.mat.uniforms.uWarm.value; u.uWarm.value[i].set(c.r, c.g, c.b);
      const pm = inWin.get(w.i);
      if (pm) {
        const U = pm.mat.uniforms;
        u.uBox.value[i].copy(U.uBox.value);
        u.uPer.value[i].set(U.uFrame.value, U.uFrames.value, U.uTilt.value, U.uFade.value);
        u.uWin2.value[i].set(w.screens, U.uFlash.value, 0, 0);
        u['uS' + i].value = U.uSprite.value;
      } else { u.uBox.value[i].set(0, 0, 0, 0); u.uWin2.value[i].set(w.screens, 0, 0, 0); }
      const pp = this.people.pointIn?.(w.i);
      if (pp && pp.state !== 'down') { u.uPt.value[i].set(1, pp.ax, pp.bits, pp.seed); u.uPt2.value[i].set(pp.state === 'falling' ? pp.t0 : -1, pp.fade, w.lift, 0); }
      else u.uPt.value[i].set(0, 0, 0, 0);
    });
    if (this.spiralOn && fov < 0.05 && sp.c.angleTo(aim) < sp.rad) this.spiralSeen = true;
  }
}
