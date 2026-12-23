import { T, C, box, cyl, grp, sign, bake, pool } from "./kit.js";
// Where each stall stands, how much room it takes and where its customers go.
export const SPOTS = [
  { x: 3.6, z: 4.2, ry: Math.PI / 4, r: 2.9, top: 5.4 },
  { x: -4.6, z: 4.6, ry: Math.PI / 2, r: 3.2, top: 4.4 },
  { x: 5.8, z: -5.2, ry: 0, r: 3.3, top: 5 },
  { x: -8.4, z: -2.6, ry: Math.PI / 2, r: 3.4, top: 4.6 },
  { x: -1.6, z: -8.2, ry: 0, r: 3.9, top: 6.6 },
];
function awning(p, y, z, w, d, a, b, n) {
  for (let i = 0; i < n; i++) {
    const X = -w / 2 + (w / n) * (i + 0.5);
    box(p, X, y, z, w / n, 0.12, d, i % 2 ? a : b).rotation.x = 0.22;
    box(p, X, y - 0.36, z + d / 2 - 0.03, w / n, 0.3, 0.08, i % 2 ? a : b);
  }
}
function crate(g, w, c, c2) {
  box(g, 0, 0.1, 0, w, 2.9, 2.6, c);
  for (let i = 0; i < w * 2; i++) box(g, -w / 2 + 0.25 + i * 0.5, 0.3, -1.33, 0.16, 2.5, 0.08, c2);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) box(g, s * (w / 2 + 0.02), 0.3, -1.05 + i * 0.52, 0.08, 2.5, 0.16, c2);
  box(g, 0, 2.98, 0, w + 0.08, 0.12, 2.7, c2);
}
function lantern(g, x, y, z, c, L) { cyl(g, x, y, z, 0.2, 0.34, c, 1.7); cyl(g, x, y + 0.34, z, 0.1, 0.06, C.dark); L.push([x, y + 0.17, z, 1.5, c]); }

const make = [
  (g, L) => {
    for (const a of [-1.5, 1.5]) { const w = cyl(g, a, 0, 0, 0.45, 0.16, "#20262b"); w.rotation.x = Math.PI / 2; w.position.set(a, 0.45, 0.95); }
    box(g, 0, 0.45, 0, 4.2, 1.15, 1.7, C.tom, 0, 0.1); box(g, 0, 1.6, 0, 4.5, 0.16, 2, C.wood);
    for (let i = 0; i < 5; i++) box(g, -1.7 + i * 0.85, 0.62, 0.88, 0.7, 0.75, 0.06, i % 2 ? "#ffd9a0" : "#d63f20");
    for (const a of [-2, 2]) for (const b of [-0.8, 0.8]) box(g, a, 1.7, b, 0.12, 2.1, 0.12, C.wood);
    awning(g, 3.75, 0.1, 4.9, 2.7, C.tom, C.cream, 9);
    for (const a of [-1.2, -0.1]) { cyl(g, a, 1.76, -0.2, 0.45, 0.5, C.steel); cyl(g, a, 2.24, -0.2, 0.38, 0.04, "#ffce73", 1.1); }
    for (let i = 0; i < 3; i++) cyl(g, 1 + i * 0.42, 1.76, 0.5, 0.12, 0.16, C.cream, 0, 0.18);
    for (let i = 0; i < 4; i++) cyl(g, 1.4, 1.76 + i * 0.12, -0.4, 0.16, 0.1, "#f4efe6", 0, 0.22);
    for (let i = 0; i < 5; i++) lantern(g, -2 + i, 2.95, 1.42, i % 2 ? C.sod : C.tom, L);
    box(g, 0, 4.22, 0, 3.8, 1.06, 0.14, "#7d2413"); sign(g, "NOODLES", 0, 4.75, 0.1, 3.6, 0.95, 0, "#ffe8c4", "#c93718");
    pool(g, 0, 2, 5, "#ff9a45", 0.55);
  },
  (g, L) => {
    crate(g, 5.4, "#2f8f86", "#24716a"); box(g, 0, 1.05, 1.31, 4.4, 1.6, 0.06, "#ffd58a", 1.1);
    for (let i = 0; i < 4; i++) box(g, -1.6 + i * 1.05, 1.2, 1.36, 0.5, 0.65, 0.06, "#7a4a2a");
    box(g, 0, 0.85, 1.6, 4.8, 0.14, 0.75, C.steel); awning(g, 3, 1.8, 5, 1.2, C.mint, C.cream, 10);
    cyl(g, 1.8, 3.1, -0.4, 0.28, 1.1, C.steel); box(g, -1.3, 3.1, -0.3, 1.2, 0.6, 1, C.steel);
    box(g, 0, 3.42, 0.8, 3.9, 0.7, 0.1, "#1d5650"); sign(g, "PREP KITCHEN", 0, 3.77, 0.87, 3.7, 0.6, 0, "#ffe8c4", "#1d5650");
    L.push([0, 1.9, 1.8, 3, "#ffcf86"]); pool(g, 0, 2.6, 4, "#ffc676", 0.45);
  },
  (g, L) => {
    box(g, 0, 0, 0, 5.4, 0.14, 3.4, "#6d4a7e"); for (const a of [-2.5, 2.5]) for (const b of [-1.5, 1.5]) box(g, a, 0.1, b, 0.13, 3.1, 0.13, "#e9e2d6");
    awning(g, 3.2, 0, 5.7, 3.7, "#7a5cc0", "#ffe8c4", 10);
    const S = ["#f2502e", "#ffb23e", "#63d8b4", "#3b7fd0", "#f4efe6", "#ff7fa5", "#4b6170", "#7a5cc0", "#a3c644"];
    for (const z of [-0.9, 0.6]) {
      box(g, -0.7, 1.75, z, 3, 0.07, 0.07, C.steel); for (const a of [-2.2, 0.8]) box(g, a, 0.1, z, 0.07, 1.7, 0.07, C.steel);
      for (let i = 0; i < 12; i++) box(g, -2.05 + i * 0.24, 0.85, z, 0.14, 0.9, 0.55, S[(i * 5 + 3) % 9]);
    }
    box(g, 1.8, 0.1, 0.4, 1.1, 0.9, 2, "#c98b5a");
    ["#f4efe6", C.tom, C.blue].forEach((c, i) => { box(g, 1.6, 1, -0.3 + i * 0.6, 0.5, 0.2, 0.3, c, 0, 0.07); box(g, 1.42, 1.1, -0.3 + i * 0.6, 0.2, 0.24, 0.28, c, 0, 0.06); });
    for (let i = 0; i < 6; i++) { box(g, -2.3 + i * 0.92, 2.75, 1.7, 0.14, 0.2, 0.14, "#ffe2a0", 2.2); L.push([-2.3 + i * 0.92, 2.85, 1.72, 1.1, "#ffd48a"]); }
    box(g, 0, 3.83, 0.1, 3.2, 1.06, 0.14, "#3a2a68"); sign(g, "THRIFT", 0, 4.36, 0.2, 3, 0.95, 0, "#fff3dc", "#59409c"); pool(g, 0, 1.6, 4.4, "#ffce8c", 0.45);
  },
  (g, L) => {
    crate(g, 6.2, "#27477e", "#1d3763"); box(g, 0, 0.3, 1.31, 5.6, 2.4, 0.06, "#101a2b");
    const s = ["#63d8b4", "#ff7fa5", "#ffb23e", "#6fb6ff", "#ff6d47"], b = ["#f2502e", "#22313c", "#7a5cc0", "#e9e2d6", "#2f8f86"];
    for (let i = 0; i < 5; i++) {
      const X = -2.2 + i * 1.1; box(g, X, 0.1, 1.55, 0.85, 2.1, 0.7, b[i]); box(g, X, 1.2, 1.92, 0.66, 0.55, 0.06, s[i], 1.7);
      box(g, X, 0.95, 2, 0.72, 0.12, 0.35, "#141c22"); box(g, X, 1.86, 1.92, 0.72, 0.24, 0.06, s[(i + 2) % 5], 1.4); L.push([X, 1.5, 2.1, 1.9, s[i]]);
    }
    box(g, 0, 3.12, 1, 4.5, 1.28, 0.14, "#0c1a2e"); sign(g, "ARCADE", 0, 3.76, 1.1, 4.2, 1.1, 0, "#63d8b4", "#10233d");
    pool(g, -1.4, 3, 3.6, "#ff7fb0", 0.35); pool(g, 1.2, 3, 4, "#5fe8c4", 0.42);
  },
  (g, L) => {
    box(g, 0, 0, 0, 7, 0.8, 3.6, "#3a2c26"); box(g, 0, 0.8, 0, 6.8, 0.06, 3.4, C.wood);
    for (const a of [-3, 3]) { box(g, a, 0.8, -1, 1.2, 2.7, 1.1, "#161c21"); for (let i = 0; i < 3; i++) { const s = cyl(g, a, 0, 0, 0.36, 0.08, "#46545d"); s.rotation.x = Math.PI / 2; s.position.set(a, 1.25 + i * 0.85, -0.42); } }
    box(g, 0, 0.86, -0.3, 2.3, 1, 0.9, "#f2502e"); box(g, 0, 1.86, -0.3, 2.5, 0.1, 1, "#161c21");
    for (const a of [-0.7, 0.7]) { cyl(g, a, 1.96, -0.3, 0.36, 0.06, "#0d1114"); cyl(g, a, 2.02, -0.3, 0.12, 0.03, C.sod, 1.2); }
    for (const a of [-3.5, 3.5]) box(g, a, 0, -1.6, 0.22, 6.4, 0.22, C.steel); box(g, 0, 6.2, -1.6, 7.2, 0.22, 0.22, C.steel);
    for (let i = 0; i < 6; i++) { const c = [C.tom, C.sod, C.mint][i % 3]; box(g, -2.8 + i * 1.12, 5.8, -1.5, 0.36, 0.4, 0.36, c, 2.2); L.push([-2.8 + i * 1.12, 6, -1.4, 2, c]); }
    box(g, 0, 3.5, -1.65, 6.6, 1.95, 0.2, "#10222b"); sign(g, "MIDNIGHT LOT", 0, 4.5, -1.5, 6.3, 1.5, 0, "#ffb23e", "#10222b"); pool(g, 0, 4.4, 6, "#ff8a4a", 0.4);
    g.userData.beams = [-2.4, -0.8, 0.8, 2.4].map((x, i) => {
      const m = new T.Mesh(new T.ConeGeometry(1.5, 9, 20, 1, true).translate(0, -4.5, 0), new T.MeshBasicMaterial({ color: [C.tom, C.sod, C.mint, "#9f7bff"][i], transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
      m.position.set(x, 5.9, -1.3); m.renderOrder = 2; g.add(m); return m;
    });
  },
];
export function stall(p, i) {
  const s = SPOTS[i], g = grp(p, s.x, s.z, s.ry), L = [];
  make[i](g, L); bake(g); g.updateMatrixWorld(true);
  const v = new T.Vector3();
  g.userData.bulbs = L.map((b) => { v.set(b[0], b[1], b[2]).applyMatrix4(g.matrixWorld); return [v.x, v.y, v.z, b[3], b[4]]; });
  return g;
}
export function conveyor(p) { // from the prep kitchen to the cart, with bowls that really ride along it
  const g = grp(p, -0.35, 4.9), L = 3.9;
  box(g, 0, 0.75, 0, L, 0.16, 1, "#2a343b"); for (const z of [-0.55, 0.55]) box(g, 0, 0.7, z, L, 0.3, 0.1, C.sod);
  for (let i = 0; i < 3; i++) for (const z of [-0.45, 0.45]) box(g, -1.6 + i * 1.6, 0, z, 0.14, 0.72, 0.14, C.steel);
  bake(g); g.userData.bowls = [];
  for (let i = 0; i < 4; i++) { const b = grp(g, 0, 0); cyl(b, 0, 0.92, 0, 0.2, 0.24, C.cream, 0, 0.33); cyl(b, 0, 1.13, 0, 0.27, 0.05, i % 2 ? "#ffb23e" : "#ff6a3e", 0.9); bake(b, false); g.userData.bowls.push(b); }
  return g;
}
export function ghost(p, i) { // the glowing outline that shows where the next stall goes
  const s = SPOTS[i], w = [0, 5.8, 5.8, 6.6, 7.2][i], d = [0, 3.4, 3.8, 3.4, 3.6][i], h = s.top - 1, g = grp(p, s.x, s.z, s.ry);
  const f = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: C.mint, transparent: true, opacity: 0.3, depthWrite: false })); f.rotation.x = -Math.PI / 2; f.position.y = 0.05; g.add(f);
  const e = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), new T.LineBasicMaterial({ color: "#a9ffe6", transparent: true, opacity: 0.8 })); e.position.y = h / 2 + 0.05; g.add(e);
  pool(g, 0, 0, 5, "#3fd0a6", 0.35); g.userData.fill = f; g.userData.edge = e; return g;
}
