import { T, C, R, reseed, pick, box, cyl, ring, grp, sign, bake, pool } from "./kit.js";
function lamp(p, x, z, ry, L) {
  const g = grp(p, x, z, ry); cyl(g, 0, 0, 0, 0.24, 0.3, "#28343c"); cyl(g, 0, 0.3, 0, 0.09, 6.4, "#3b4a53"); box(g, 0.7, 6.6, 0, 1.6, 0.12, 0.14, "#3b4a53"); box(g, 1.3, 6.45, 0, 0.8, 0.16, 0.36, "#ffd08a", 2.6);
  const X = x + Math.cos(ry) * 1.3, Z = z - Math.sin(ry) * 1.3; L.push([X, 6.4, Z, 3.6, "#ffb964"]); pool(p, X, Z, 5.5, "#ffab50", 0.42);
}
export function building(p, x, z, w, h, d, c, base = 0, lights = 0.34) {
  box(p, x, base, z, w, h, d, c); box(p, x, base + h, z, w + 0.3, 0.35, d + 0.3, "#16232c");
  for (let y = base + 1.6; y < base + h - 1; y += 1.9) {
    if (y < -16) continue;
    for (let a = -w / 2 + 0.9; a < w / 2 - 0.4; a += 1.5) { const on = R(); box(p, x + a, y, z + d / 2 + 0.02, 0.8, 1.05, 0.06, on < lights ? "#ffcf7d" : on < lights + 0.05 ? "#8fe3d0" : "#1a2a35", on < lights + 0.05 ? 0.9 : 0); }
    for (let a = -d / 2 + 0.9; a < d / 2 - 0.4; a += 1.5) { const on = R() < lights; box(p, x + w / 2 + 0.02, y, z + a, 0.06, 1.05, 0.8, on ? "#ffcf7d" : "#1a2a35", on ? 0.9 : 0); }
  }
  if (R() < 0.6) { cyl(p, x - w / 5, base + h + 0.35, z, 0.9, 1.5, "#5b4636"); cyl(p, x - w / 5, base + h + 1.85, z, 0.95, 0.6, "#3d2f25", 0, 0.05); } else box(p, x + w / 5, base + h + 0.35, z, 1.4, 0.9, 1.2, C.steel);
}
const BRICK = ["#7b4a3c", "#46606d", "#5d4f72", "#37606a", "#8a6a4a", "#4a5674"];
function car(p, c) {
  const g = grp(p); box(g, 0, 0.35, 0, 4, 0.75, 1.8, c, 0, 0.16); box(g, -0.2, 1.05, 0, 2.2, 0.7, 1.6, "#1b2a34", 0, 0.18); box(g, -0.2, 1.7, 0, 2, 0.1, 1.5, c);
  for (const a of [-1.2, 1.2]) for (const b of [-0.85, 0.85]) { const w = cyl(g, a, 0, b, 0.38, 0.24, "#12181c"); w.rotation.x = Math.PI / 2; w.position.set(a, 0.38, b); }
  for (const b of [-0.6, 0.6]) { box(g, 2, 0.6, b, 0.06, 0.22, 0.36, "#fff0c4", 2); box(g, -2, 0.6, b, 0.06, 0.2, 0.36, "#ff3b2e", 1.4); }
  bake(g, false); pool(g, 4.2, 0, 2.8, "#ffe9b8", 0.5); pool(g, -2.8, 0, 1.3, "#ff3b2e", 0.35); return g;
}
function fence(p) {
  for (let i = 0; i < 12; i++) { box(p, -11 + i * 2, 0, -11, 0.12, 2.2, 0.12, C.steel); box(p, -11, 0, -11 + i * 2, 0.12, 2.2, 0.12, C.steel); }
  for (const y of [0.5, 1.3, 2.1]) { box(p, 0, y, -11, 22, 0.06, 0.05, C.steel); box(p, -11, y, 0, 0.05, 0.06, 22, C.steel); }
}
const build = {
  lot(g, L, fx) {
    box(g, 0, -1, 0, 150, 0.98, 150, "#1d2b34"); box(g, 0, -0.5, 0, 23, 0.52, 23, "#4a5a64"); box(g, 0, -0.4, 0, 22, 0.43, 22, "#3a4a55");
    for (let i = 0; i < 7; i++) { box(g, -9.5 + i * 3.1, 0.03, 9.2, 0.12, 0.012, 3.2, "#c9d2cf"); box(g, 9.2, 0.03, -9.5 + i * 3.1, 3.2, 0.012, 0.12, "#c9d2cf"); }
    for (let i = 0; i < 12; i++) box(g, R() * 18 - 9, 0.03, R() * 18 - 9, 0.8 + R() * 1.6, 0.012, 0.6 + R() * 1.4, pick(["#32414b", "#42525d"]));
    for (let i = -9; i < 11; i++) if (i !== 3) { box(g, i * 5, 0, 17, 2.2, 0.03, 0.2, C.sod, 0.5); box(g, 17, 0, i * 5, 0.2, 0.03, 2.2, C.sod, 0.5); }
    box(g, 0, -0.3, 13, 80, 0.34, 2.2, "#5b6c76"); box(g, 13, -0.3, -13, 2.2, 0.34, 50, "#5b6c76"); fence(g);
    [[-9, -16, 8, 15, 6], [0, -17, 7, 10, 7], [8.5, -16.5, 7.5, 18, 6.5], [-17, -17, 7, 22, 7], [-16.5, -7.5, 6.5, 11, 8], [-17, 2, 7, 17, 7.5], [-16.5, 11, 6.5, 9, 7.5], [-27, -10, 8, 26, 9], [-9, -27, 9, 25, 8], [5, -28, 9, 29, 8], [-28, 5, 8, 30, 9], [-28, -28, 12, 36, 12], [-17, 27, 7, 14, 8], [27, -17, 8, 20, 7], [28, -30, 9, 27, 9], [-29, 28, 9, 19, 9]].forEach((b, i) => building(g, ...b, BRICK[i % 6]));
    lamp(g, -9.8, 9.8, 0, L); lamp(g, 9.8, -9.8, -Math.PI / 2, L); lamp(g, 10.6, -1, -Math.PI / 2, L); lamp(g, -2.4, 10.6, 0, L);
    fx.spawn = [[-13, 12.9], [22, 12.9], [12.9, -13], [12.9, 22]];
    const cs = ["#d8a13a", "#3b7fd0", "#e9e2d6", "#c93718"].map((c) => car(g, c));
    fx.move.push((t) => cs.forEach((c, i) => {
      const u = ((t * 6 + i * 31) % 124) - 62;
      if (i === 0) c.position.set(u, 0, 18.7); else if (i === 1) { c.position.set(18.7, 0, -u); c.rotation.y = Math.PI / 2; } else if (i === 2) { c.position.set(-u, 0, 15.3); c.rotation.y = Math.PI; } else { c.position.set(15.3, 0, u); c.rotation.y = -Math.PI / 2; }
    }));
  },
  roof(g, L, fx) {
    box(g, 0, -40, 0, 24, 40, 24, "#7b4a3c"); box(g, 0, -0.1, 0, 23, 0.13, 23, "#454f57");
    for (let y = -14; y < -1.5; y += 2) for (let a = -10.5; a < 11; a += 1.9) { const q = R() < 0.4, r = R() < 0.4; box(g, a, y, 12.02, 1, 1.15, 0.06, q ? "#ffcf7d" : "#1a2a35", q ? 0.9 : 0); box(g, 12.02, y, a, 0.06, 1.15, 1, r ? "#ffcf7d" : "#1a2a35", r ? 0.9 : 0); }
    for (const s of [-1, 1]) { box(g, 0, 0, s * 11.8, 24, s < 0 ? 1.1 : 0.5, 0.4, "#5b3a30"); box(g, s * 11.8, 0, 0, 0.4, s < 0 ? 1.1 : 0.5, 24, "#5b3a30"); }
    for (let i = 0; i < 9; i++) box(g, R() * 18 - 9, 0.03, R() * 18 - 9, 1.5 + R() * 2, 0.012, 1.5 + R() * 2, pick(["#3c464e", "#4e5961"]));
    box(g, 9.6, 0, 9.6, 2.6, 2.8, 2.6, "#5f6f78"); box(g, 9.6, 0, 8.27, 1.2, 2.1, 0.06, "#ffd58a", 1.1); box(g, 9.6, 2.8, 9.6, 2.9, 0.2, 2.9, "#2b3840"); L.push([9.6, 2.6, 8, 2.4, "#ffd08a"]); pool(g, 9.6, 7, 3, "#ffc676", 0.5);
    cyl(g, -9.4, 0, 9, 1.3, 2.8, "#6a4a35"); cyl(g, -9.4, 2.8, 9, 1.45, 0.9, "#3d2f25", 0, 0.05); box(g, 9.5, 0, -10, 1.8, 1, 1.4, C.steel);
    for (let i = 0; i < 34; i++) { const a = i * 2.4, d = 24 + (i % 5) * 9, h = 22 + R() * 34, front = Math.cos(a) + Math.sin(a) > 0.1; building(g, Math.cos(a) * d, Math.sin(a) * d, 7 + R() * 4, front ? h * 0.55 : h, 7 + R() * 4, BRICK[i % 6], -40, 0.3); }
    lamp(g, -10.6, 10.6 - 4, 0, L); lamp(g, 10.6, -7, -Math.PI / 2, L);
    fx.spawn = [[9.6, 7.6], [8.6, 7.4]];
    const red = pool(g, -9.4, 9, 1.4, "#ff3b2e", 0.8, 3.9); fx.move.push((t) => { red.material.opacity = 0.3 + 0.6 * (Math.sin(t * 3) > 0 ? 1 : 0); });
  },
  pier(g, L, fx) {
    for (let i = 0; i < 26; i++) box(g, -11.5 + i * 0.92, -0.2, 0, 0.86, 0.23, 24, i % 3 ? "#8a5836" : "#75492d");
    for (const a of [-11, -5.5, 0, 5.5, 11]) for (const b of [-11, -4, 4, 11.4]) cyl(g, a, -3, b, 0.35, 2.9, "#4a2f20");
    box(g, 24, -0.2, 0, 26, 0.2, 5, "#75492d"); for (let i = 0; i < 6; i++) for (const s of [-2.3, 2.3]) box(g, 13 + i * 4, 0, s, 0.14, 1.2, 0.14, "#e9e2d6");
    for (let i = 0; i < 13; i++) { box(g, -11.8, 0, -12 + i * 2, 0.14, 1.2, 0.14, "#e9e2d6"); box(g, -12 + i * 2, 0, -11.8, 0.14, 1.2, 0.14, "#e9e2d6"); } box(g, -11.8, 1.15, 0, 0.12, 0.1, 24, "#e9e2d6"); box(g, 0, 1.15, -11.8, 24, 0.1, 0.12, "#e9e2d6");
    for (let i = 0; i < 26; i++) { const x = -75 + i * 6; building(g, x, -78 - (i % 3) * 5, 5, 5 + R() * 15, 5, BRICK[i % 6], -3, 0.4); }
    lamp(g, -10.8, 9.8, 0, L); lamp(g, 10.6, -9.6, -Math.PI / 2, L); lamp(g, 11, 5, Math.PI * 0.75, L);
    const sea = new T.Mesh(new T.PlaneGeometry(260, 260, 52, 52), new T.MeshLambertMaterial({ color: "#1a5a72", flatShading: true })); sea.rotation.x = -Math.PI / 2; sea.position.y = -2; g.add(sea);
    const P = sea.geometry.attributes.position; let k = 0;
    fx.move.push((t) => { if (k++ % 3) return; for (let i = 0; i < P.count; i++) P.setZ(i, Math.sin(P.getX(i) * 0.35 + t * 0.9) * 0.28 + Math.cos(P.getY(i) * 0.4 + t * 0.7) * 0.28); P.needsUpdate = true; });
    const base = grp(g, 3, -21), w = grp(g, 3, -20, 0, 11); for (const s of [-3.4, 3.4]) { const l = box(base, s * 0.5, -2, 0, 0.5, 13.6, 0.5, "#e9e2d6"); l.rotation.z = s * 0.07; } box(base, 0, -2.4, 0, 12, 0.8, 5, "#75492d"); bake(base);
    ring(w, 0, 0, 0, 9, 0.16, C.sod, 1.5); ring(w, 0, 0, 0, 5, 0.1, C.tom, 1.5); for (let i = 0; i < 6; i++) box(w, 0, -9, 0, 0.12, 18, 0.12, "#e9e2d6").rotation.z = 0; [...w.children].slice(2).forEach((m, i) => { m.position.set(0, 0, 0); m.rotation.z = i * Math.PI / 6; }); bake(w);
    const pods = []; for (let i = 0; i < 12; i++) { const q = grp(g); box(q, 0, -1.3, 0, 1.4, 1.2, 1.4, [C.tom, C.sod, C.mint, C.blue][i % 4], 0, 0.2); box(q, 0, -0.9, 0.72, 1, 0.5, 0.04, "#ffe2a0", 1.4); bake(q); pods.push(q); }
    fx.move.push((t) => { w.rotation.z = t * 0.1; pods.forEach((q, i) => { const a = t * 0.1 + i * Math.PI / 6; q.position.set(3 + Math.cos(a) * 9, 11 + Math.sin(a) * 9, -20); }); });
    fx.spawn = [[30, -1], [30, 1], [27, 0]];
  },
  metro(g, L, fx) {
    box(g, 0, -0.5, 0, 26, 0.5, 26, "#77878d"); for (let i = 0; i < 12; i++) { box(g, -12 + i * 2.1, 0.005, 0, 0.06, 0.012, 25, "#5f6f76"); box(g, 0, 0.005, -12 + i * 2.1, 25, 0.012, 0.06, "#5f6f76"); }
    box(g, 0, 0.005, 12.4, 26, 0.02, 0.7, C.sod, 0.7); box(g, -12.6, 0, 0, 0.6, 11, 26, "#cfdcd7"); box(g, 0, 0, -12.6, 26, 11, 0.6, "#cfdcd7");
    for (let i = 0; i < 12; i++) { box(g, -12.28, 0, -11.5 + i * 2.1, 0.06, 11, 0.1, "#9fb3ad"); box(g, -11.5 + i * 2.1, 0, -12.28, 0.1, 11, 0.06, "#9fb3ad"); }
    box(g, -12.26, 7.4, 0, 0.1, 0.9, 25, "#2f8f86"); box(g, 0, 7.4, -12.26, 25, 0.9, 0.1, "#2f8f86");
    sign(g, "LAST STOP", 6.6, 9.4, -12.2, 7, 1.5, 0, "#ffe8c4", "#10222b"); sign(g, "LAST STOP", -12.2, 9.4, 5, 7, 1.5, Math.PI / 2, "#ffe8c4", "#10222b");
    for (const [x, z] of [[-11, -11], [11, -11], [-11, 11]]) { box(g, x, 0, z, 1.1, 11, 1.1, "#b9c9c4"); box(g, x, 0, z, 1.25, 1, 1.25, "#2f8f86"); }
    for (const x of [-6, 5]) { box(g, x, 10.6, -11.8, 6, 0.2, 0.4, "#eafff6", 1.8); L.push([x - 2, 10.6, -11.6, 4, "#c9f5e6"], [x + 2, 10.6, -11.6, 4, "#c9f5e6"]); }
    for (const z of [-5, 6]) { box(g, -11.8, 10.6, z, 0.4, 0.2, 6, "#eafff6", 1.8); L.push([-11.6, 10.6, z, 5, "#c9f5e6"]); }
    box(g, 0, -2.4, 16.4, 120, 0.4, 7, "#1b2429"); for (const z of [14.8, 18]) box(g, 0, -2, z, 120, 0.16, 0.2, C.steel); for (let i = -28; i < 29; i++) box(g, i * 2, -2.05, 16.4, 0.5, 0.1, 4.6, "#3a2c26");
    box(g, 0, -2.4, 13, 26, 2.1, 0.2, "#4c5a60"); box(g, 0, -2.4, 0, 150, 0.1, 150, "#0b161c");
    pool(g, 0, 0, 15, "#cfeee2", 0.16);
    const tr = grp(g, 0, 16.4, 0, -1.8); for (let i = 0; i < 3; i++) { const x = (i - 1) * 13.4; box(tr, x, 0.1, 0, 13, 3.7, 4.4, "#d9572f", 0, 0.4); box(tr, x, 1.7, 0, 12.2, 1.2, 4.46, "#ffe2a0", 1.1); for (let k = 0; k < 4; k++) box(tr, x - 4.6 + k * 3.05, 0.4, 0, 0.35, 2.9, 4.5, "#b8431f"); } bake(tr, false);
    fx.move.push((t) => { const u = t % 34; tr.position.x = u < 6 ? -90 + 90 * (1 - Math.pow(1 - u / 6, 3)) : u < 20 ? 0 : 90 * Math.pow((u - 20) / 7, 3); tr.visible = u < 27.5; });
    fx.spawn = [[-9, 12], [-3, 12], [4, 12], [10, 12]];
  },
};
export const SKY = { lot: "#14303a", roof: "#152a44", pier: "#123648", metro: "#0f1f26" };
export function place(scene, id) {
  reseed(7); const g = grp(scene), bulbs = [], fx = { spawn: [], move: [] };
  build[id](g, bulbs, fx);
  // Bake only what is still painted directly here: cars, wheels and trains baked themselves already.
  bake(g); g.userData.bulbs = bulbs; g.userData.fx = fx; return g;
}
export function festoon(p, id) { // string lights, hung once the place starts to feel like a market
  const g = grp(p), L = [], h = 6.4, a = [[-9.8, h, 9.8], [9.8, h, -9.8], [10.4, h, 10.4], [-9.8, h, -9.8]];
  const A = new T.Vector3(), B = new T.Vector3(), v = new T.Vector3(), q = new T.Vector3();
  for (const [x, , z] of a) cyl(g, x, 0, z, 0.08, h, "#3b4a53");
  for (const [i, j, n, sag] of [[0, 1, 20, 2], [1, 2, 14, 1.3], [0, 2, 14, 1.3], [3, 1, 14, 1.2], [3, 0, 14, 1.2]]) {
    A.fromArray(a[i]); B.fromArray(a[j]);
    for (let k = 0; k <= n; k++) {
      v.lerpVectors(A, B, k / n); v.y -= Math.sin((k / n) * Math.PI) * sag;
      if (k) { const d = v.distanceTo(q), m = box(g, 0, 0, 0, 0.03, d, 0.03, "#1a242a"); m.position.copy(v).add(q).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.clone().sub(v).normalize()); }
      if (k && k < n) { const c = k % 4 === 2 ? "#ff9a5c" : "#ffd48a"; box(g, v.x, v.y - 0.24, v.z, 0.16, 0.2, 0.16, c, 2.2); L.push([v.x, v.y - 0.14, v.z, 1.25, c]); }
      q.copy(v);
    }
  }
  bake(g, false); g.userData.bulbs = L; return g;
}
