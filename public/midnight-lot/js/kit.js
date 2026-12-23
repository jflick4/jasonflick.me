// Block-building kit: draw with little coloured boxes, then bake() a whole group into two draw calls.
import * as T from "../vendor/three.module.min.js";
import { RoundedBoxGeometry } from "../vendor/RoundedBoxGeometry.js";
export { T };
export const C = { tom: "#f2502e", sod: "#ffb23e", mint: "#63d8b4", cream: "#ffe8c4", wood: "#9a5b34", dark: "#1c2a33", steel: "#8fa3ad", blue: "#3b7fd0", pink: "#ff7fa5" };
export const SHIRTS = ["#f2502e", "#ffb23e", "#63d8b4", "#3b7fd0", "#f4efe6", "#ff7fa5", "#4b6170", "#7a5cc0", "#a3c644"];
let seed = 7;
export const reseed = (n) => { seed = n; };
export const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export const pick = (a) => a[Math.floor(R() * a.length)];

const geos = {}, mats = {};
// While something is being worn, every colour drawn goes through it. See skins.js.
let worn = null;
export const wear = (w) => { worn = w; };
export const tint = (c) => (worn ? worn.light(c) : c);
export function boxGeo(w, h, d, r) {
  const k = [w, h, d, r].map((n) => n.toFixed(3)).join();
  return geos[k] || (geos[k] = r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new T.BoxGeometry(w, h, d));
}
function paint(c, e) {
  let k = c + e, f = null;
  if (worn) { f = worn.paint(c, e); c = f.c; e = f.e; k = [c, e, f.metal, f.rough].join(); }
  return mats[k] || (mats[k] = { c: new T.Color(c).multiplyScalar(e || 1), e, metal: f ? f.metal : 0, rough: f ? f.rough : 1 });
}
function add(p, g, x, y, z, c, e) {
  const m = new T.Mesh(g); m.position.set(x, y, z); m.userData.paint = paint(c, e); p.add(m); return m;
}
// x and z are the centre, y is the underside. e > 0 makes it glow.
export const box = (p, x, y, z, w, h, d, c, e = 0, r = 0) => (worn && worn.mat && !r && Math.min(w, h, d) > 0.15 ? (r = Math.min(0.07, Math.min(w, h, d) / 4)) : 0, add(p, boxGeo(w, h, d, r), x, y + h / 2, z, c, e));
export const cyl = (p, x, y, z, r, h, c, e = 0, r2 = r, n = 12) => add(p, new T.CylinderGeometry(r2, r, h, n), x, y + h / 2, z, c, e);
export const ball = (p, x, y, z, r, c, e = 0) => add(p, new T.SphereGeometry(r, 10, 8), x, y, z, c, e);
export const ring = (p, x, y, z, r, t, c, e = 0) => add(p, new T.TorusGeometry(r, t, 6, 28), x, y, z, c, e);
export function grp(p, x = 0, z = 0, ry = 0, y = 0) { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g); return g; }

export const lit = new T.MeshLambertMaterial({ vertexColors: true });
export const glow = new T.MeshBasicMaterial({ vertexColors: true });
// Flattens every painted mesh under g into g itself. Anything unpainted (signs, moving parts) is left alone.
export function bake(g, shadow = true) {
  g.updateMatrixWorld(true);
  const hd = worn && worn.mat, inv = new T.Matrix4().copy(g.matrixWorld).invert(), m4 = new T.Matrix4(), n3 = new T.Matrix3(), v = new T.Vector3();
  const sets = [[], []], dead = [];
  g.traverse((o) => { if (o.userData.paint && !o.userData.live) { sets[o.userData.paint.e ? 1 : 0].push(o); dead.push(o); } });
  const made = sets.map((list, k) => {
    if (!list.length) return null;
    let nv = 0, ni = 0;
    for (const o of list) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(ni), surf = hd && !k ? new Float32Array(nv * 2) : null;
    let a = 0, b = 0;
    for (const o of list) {
      const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, c = o.userData.paint.c, n = P.count;
      m4.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m4);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m4).toArray(pos, (a + i) * 3);
        v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize().toArray(nor, (a + i) * 3);
        c.toArray(col, (a + i) * 3);
        if (surf) { surf[(a + i) * 2] = o.userData.paint.metal; surf[(a + i) * 2 + 1] = o.userData.paint.rough; }
      }
      if (G.index) for (let i = 0; i < G.index.count; i++) idx[b++] = G.index.getX(i) + a;
      else for (let i = 0; i < n; i++) idx[b++] = i + a;
      a += n;
    }
    const G = new T.BufferGeometry();
    G.setAttribute("position", new T.BufferAttribute(pos, 3));
    G.setAttribute("normal", new T.BufferAttribute(nor, 3));
    G.setAttribute("color", new T.BufferAttribute(col, 3));
    if (surf) G.setAttribute("surf", new T.BufferAttribute(surf, 2));
    G.setIndex(new T.BufferAttribute(idx, 1));
    const mesh = new T.Mesh(G, k ? glow : hd || lit);
    mesh.castShadow = !k && shadow; mesh.receiveShadow = !k;
    return mesh;
  });
  for (const o of dead) o.parent.remove(o);
  for (const m of made) if (m) g.add(m);
  return g;
}
export function dispose(g) {
  g.traverse((o) => {
    if (o.geometry && !o.userData.shared) o.geometry.dispose();
    if (o.material && o.material.map && o.userData.sign) { o.material.map.dispose(); o.material.dispose(); }
  });
  if (g.parent) g.parent.remove(g);
}
export function sign(p, s, x, y, z, w, h, ry, fg, bg) {
  if (worn && worn.sign) { bg = worn.sign[0]; fg = worn.sign[1]; }
  const c = document.createElement("canvas"); c.width = 512; c.height = Math.round(512 * h / w);
  const g = c.getContext("2d"); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  let f = c.height * 0.78; do { g.font = `${f}px "Lilita One", sans-serif`; f *= 0.95; } while (g.measureText(s).width > 465);
  g.fillText(s, 256, c.height * 0.54);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t }));
  m.position.set(x, y, z); m.rotation.y = ry; m.userData.sign = true; p.add(m); return m;
}
let dot;
export function dotTex() {
  if (dot) return dot;
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.18, "rgba(255,255,255,.55)"); r.addColorStop(0.5, "rgba(255,255,255,.14)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (dot = new T.CanvasTexture(c));
}
// A soft pool of light on the ground: looks like a lamp, costs almost nothing.
export function pool(p, x, z, r, c, o = 0.5, y = 0.06) {
  c = tint(c);
  const m = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), new T.MeshBasicMaterial({ map: dotTex(), color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; p.add(m); return m;
}
// Every bulb in the scene as one cloud of glowing dots. bulbs: [x, y, z, size, colour]
export function halos(p, bulbs) {
  const n = bulbs.length, g = new T.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), c = new T.Color();
  bulbs.forEach((b, i) => { pos.set(b.slice(0, 3), i * 3); c.set(b[4]).toArray(col, i * 3); sz[i] = b[3]; });
  g.setAttribute("position", new T.BufferAttribute(pos, 3)); g.setAttribute("color", new T.BufferAttribute(col, 3)); g.setAttribute("size", new T.BufferAttribute(sz, 1));
  const m = new T.ShaderMaterial({
    uniforms: { map: { value: dotTex() }, t: { value: 0 }, px: { value: 800 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: "attribute float size;attribute vec3 color;varying vec3 vC;uniform float t,px;void main(){vec4 e=modelViewMatrix*vec4(position,1.);float k=.86+.14*sin(t*2.3+position.x*3.1+position.z*1.7);vC=color*k;gl_Position=projectionMatrix*e;gl_PointSize=min(180.,size*px/-e.z);}",
    fragmentShader: "uniform sampler2D map;varying vec3 vC;void main(){gl_FragColor=vec4(vC*texture2D(map,gl_PointCoord).a,1.);}",
  });
  const q = new T.Points(g, m); q.frustumCulled = false; q.renderOrder = 3; p.add(q); return q;
}
