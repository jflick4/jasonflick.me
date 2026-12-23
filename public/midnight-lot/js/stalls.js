import { T, C, box, cyl, ball, ring, grp, sign, bake, pool, tint } from "./kit.js";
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

const make = {
  noodle(g, L) {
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
  kitchen(g, L) {
    crate(g, 5.4, "#2f8f86", "#24716a"); box(g, 0, 1.05, 1.31, 4.4, 1.6, 0.06, "#ffd58a", 1.1);
    for (let i = 0; i < 4; i++) box(g, -1.6 + i * 1.05, 1.2, 1.36, 0.5, 0.65, 0.06, "#7a4a2a");
    box(g, 0, 0.85, 1.6, 4.8, 0.14, 0.75, C.steel); awning(g, 3, 1.8, 5, 1.2, C.mint, C.cream, 10);
    cyl(g, 1.8, 3.1, -0.4, 0.28, 1.1, C.steel); box(g, -1.3, 3.1, -0.3, 1.2, 0.6, 1, C.steel);
    box(g, 0, 3.42, 0.8, 3.9, 0.7, 0.1, "#1d5650"); sign(g, "PREP KITCHEN", 0, 3.77, 0.87, 3.7, 0.6, 0, "#ffe8c4", "#1d5650");
    L.push([0, 1.9, 1.8, 3, "#ffcf86"]); pool(g, 0, 2.6, 4, "#ffc676", 0.45);
  },
  thrift(g, L) {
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
  arcade(g, L) {
    crate(g, 6.2, "#27477e", "#1d3763"); box(g, 0, 0.3, 1.31, 5.6, 2.4, 0.06, "#101a2b");
    const s = ["#63d8b4", "#ff7fa5", "#ffb23e", "#6fb6ff", "#ff6d47"], b = ["#f2502e", "#22313c", "#7a5cc0", "#e9e2d6", "#2f8f86"];
    for (let i = 0; i < 5; i++) {
      const X = -2.2 + i * 1.1; box(g, X, 0.1, 1.55, 0.85, 2.1, 0.7, b[i]); box(g, X, 1.2, 1.92, 0.66, 0.55, 0.06, s[i], 1.7);
      box(g, X, 0.95, 2, 0.72, 0.12, 0.35, "#141c22"); box(g, X, 1.86, 1.92, 0.72, 0.24, 0.06, s[(i + 2) % 5], 1.4); L.push([X, 1.5, 2.1, 1.9, s[i]]);
    }
    box(g, 0, 3.12, 1, 4.5, 1.28, 0.14, "#0c1a2e"); sign(g, "ARCADE", 0, 3.76, 1.1, 4.2, 1.1, 0, "#63d8b4", "#10233d");
    pool(g, -1.4, 3, 3.6, "#ff7fb0", 0.35); pool(g, 1.2, 3, 4, "#5fe8c4", 0.42);
  },
  stage(g, L) {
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

  taco(g, L) { // a little truck with a serving hatch and one very large taco
    for (const a of [-1.5, 1.3]) for (const b of [-0.95, 0.95]) { const w = cyl(g, a, 0, 0, 0.45, 0.2, "#20262b"); w.rotation.x = Math.PI / 2; w.position.set(a, 0.45, b); const k = cyl(g, a, 0, 0, 0.18, 0.24, C.steel); k.rotation.x = Math.PI / 2; k.position.set(a, 0.45, b); }
    box(g, -0.45, 0.45, 0, 4, 2.9, 2, C.mint, 0, 0.14); box(g, 2, 0.45, 0, 1.1, 1.7, 1.9, C.mint, 0, 0.18); box(g, 2.2, 1.35, 0, 0.75, 0.7, 1.94, "#14232c"); box(g, -0.45, 0.85, 0, 4.06, 0.2, 2.06, C.cream);
    box(g, -0.45, 1.65, 1, 3.1, 1.25, 0.08, "#ffd58a", 1.1); for (let i = 0; i < 3; i++) box(g, -1.4 + i * 0.95, 1.75, 1.05, 0.4, 0.6, 0.05, i % 2 ? C.tom : "#7a4a2a"); box(g, -0.45, 1.5, 1.3, 3.3, 0.1, 0.65, C.wood);
    for (let i = 0; i < 3; i++) { const t = cyl(g, 0, 0, 0, 0.2, 0.1, C.sod, 0, 0.2, 12); t.rotation.x = Math.PI / 2; t.position.set(-1.3 + i * 0.6, 1.72, 1.35); } awning(g, 3.1, 1.6, 3.6, 1.1, C.tom, C.cream, 8);
    for (const x of [2.56]) for (const z of [-0.6, 0.6]) box(g, x, 0.85, z, 0.06, 0.26, 0.3, "#fff0c4", 2);
    const q = grp(g, -1.6, -0.2, 0.35, 3.75); for (const z of [-0.36, 0.36]) { const s = cyl(q, 0, 0, 0, 1.05, 0.16, "#ffc95c", 0, 1.05, 24); s.rotation.x = Math.PI / 2 + z * 0.7; s.position.set(0, 0.72, z); } for (let i = 0; i < 7; i++) { const a = 0.3 + i * 0.42; box(q, Math.cos(a) * 0.92, 0.6 + Math.sin(a) * 0.95, 0, 0.42, 0.34, 0.42, [C.tom, "#7fc24a", "#fff3dc", "#7a4a2a"][i % 4], 0, 0.08); }
    box(g, 0.95, 3.35, 0.2, 2.6, 1, 0.14, "#7d2413"); sign(g, "TACOS", 0.95, 3.85, 0.3, 2.45, 0.9, 0, "#ffe8c4", "#c93718"); for (let i = 0; i < 5; i++) lantern(g, -2 + i * 0.8, 2.5, 2.1, i % 2 ? C.sod : C.tom, L); pool(g, -0.4, 2.2, 5, "#ffb045", 0.55);
  },
  tortilla(g, L) { // clay oven with a fire in it
    box(g, 0, 0, 0, 5.4, 0.2, 2.8, "#6b4a3a"); box(g, -1.3, 0.2, -0.1, 2.7, 1, 2.3, "#b8683f"); ball(g, -1.3, 1.2, -0.1, 1.28, "#d98a55"); cyl(g, -1.3, 2.2, -0.5, 0.24, 1.5, "#b8683f"); box(g, -1.3, 1.15, 1, 1, 0.75, 0.3, "#3a1d12"); box(g, -1.3, 1.2, 1.12, 0.75, 0.5, 0.14, "#ff8a2e", 1.9);
    for (let i = 0; i < 5; i++) cyl(g, -2.3 + i * 0.5, 0.35 + (i % 2) * 0.25, 1.06, 0.13, 0.3, "#8a5836");
    box(g, 1.3, 0.2, 0.2, 2.4, 1.15, 1.7, C.wood); box(g, 1.3, 1.35, 0.2, 2.6, 0.12, 1.9, C.cream); for (let i = 0; i < 6; i++) cyl(g, 0.75, 1.47 + i * 0.09, 0.3, 0.42, 0.07, i % 2 ? "#ffe2a0" : "#f0c878", 0, 0.42, 16); cyl(g, 1.8, 1.47, 0.3, 0.5, 0.14, C.steel, 0, 0.5, 16); cyl(g, 1.8, 1.61, 0.3, 0.4, 0.05, "#ffe2a0");
    for (const a of [0.15, 2.45]) for (const b of [-0.6, 1]) box(g, a, 1.4, b, 0.11, 1.75, 0.11, C.wood); awning(g, 3.2, 0.2, 2.9, 2.2, C.sod, C.cream, 6); box(g, 0.2, 3.5, 0.9, 3.6, 0.72, 0.1, "#7d2413"); sign(g, "TORTILLAS", 0.2, 3.86, 0.97, 3.4, 0.6, 0, "#ffe8c4", "#a8401f"); L.push([-1.3, 1.5, 1.4, 3.4, "#ff8a3a"], [1.3, 2.8, 0.8, 2, "#ffcf86"]); pool(g, -0.8, 2.4, 4.2, "#ff9440", 0.55);
  },
  boba(g, L) { // round bar under a giant cup
    cyl(g, 0, 0, 0, 2.6, 0.14, "#6d4a7e", 0, 2.6, 28); cyl(g, 0, 0.14, 0.1, 1.9, 1.05, C.pink, 0, 1.9, 24); cyl(g, 0, 1.19, 0.1, 2.1, 0.14, C.cream, 0, 2.1, 24); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; box(g, Math.sin(a) * 1.9, 0.3, 0.1 + Math.cos(a) * 1.9, 0.3, 0.7, 0.3, i % 2 ? C.cream : C.pink, 0, 0.1); }
    for (let i = 0; i < 6; i++) { const a = -0.9 + i * 0.36, x = Math.sin(a) * 1.8, z = 0.1 + Math.cos(a) * 1.8; cyl(g, x, 1.33, z, 0.12, 0.36, ["#d9a066", "#ff9fbd", "#a3c644"][i % 3], 0, 0.16); cyl(g, x, 1.69, z, 0.17, 0.05, "#fff3dc"); cyl(g, x + 0.04, 1.6, z, 0.025, 0.4, C.tom); }
    for (const a of [-1.55, 1.55]) box(g, a, 1.3, -0.5, 0.14, 1.9, 0.14, C.cream); cyl(g, 0, 3.1, 0, 2.5, 0.5, C.pink, 0, 1.5, 24); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; box(g, Math.sin(a) * 2.45, 2.95, Math.cos(a) * 2.45, 0.2, 0.24, 0.2, "#ffd8ec", 2); L.push([Math.sin(a) * 2.45, 3, Math.cos(a) * 2.45, 1.2, "#ff9fd0"]); }
    const c = grp(g, 0, 0, 0, 3.55); cyl(c, 0, 0, 0, 0.72, 1.6, "#d9a878", 0, 0.95, 20); for (let i = 0; i < 14; i++) ball(c, Math.sin(i * 1.1) * (0.74 + (i % 3) * 0.05), 0.2 + (i % 3) * 0.2, Math.cos(i * 1.1) * (0.74 + (i % 3) * 0.05), 0.14, "#2a1712"); cyl(c, 0, 1.6, 0, 1.02, 0.12, "#fff3dc", 0, 1.02, 20); cyl(c, 0.2, 1.4, 0, 0.1, 1.3, C.tom).rotation.z = -0.18;
    box(g, 0, 3.2, 2.35, 2.9, 0.95, 0.12, "#7a2f66"); sign(g, "BOBA", 0, 3.68, 2.43, 2.6, 0.75, 0, "#fff3dc", "#b8478f"); pool(g, 0, 2, 5, "#ff8ac4", 0.5);
  },
  fish(g, L) { // a fishing boat that never went back out
    box(g, -0.3, 0.35, 0, 3.7, 1.15, 1.8, C.blue, 0, 0.12); for (let i = 0; i < 5; i++) box(g, 1.65 + i * 0.22, 0.45 + i * 0.07, 0, 0.26, 1.1, 1.7 - i * 0.34, C.blue); box(g, 0, 1.4, 0, 4.4, 0.18, 1.95, "#f4efe6"); box(g, -0.2, 0.62, 0, 3.94, 0.18, 1.86, C.tom); for (const a of [-1.4, 1]) box(g, a, 0, 0, 0.35, 0.4, 2, C.wood);
    box(g, -0.1, 1.58, 0.35, 3.7, 0.12, 1.3, C.wood); for (let i = 0; i < 4; i++) { box(g, -1.4 + i * 0.8, 1.7, 0.6, 0.5, 0.22, 0.4, "#f6e3b8", 0, 0.05); for (let k = 0; k < 4; k++) box(g, -1.55 + i * 0.8 + k * 0.1, 1.82, 0.55 + (k % 2) * 0.12, 0.07, 0.3, 0.07, C.sod); }
    for (const a of [-1.8, 1.7]) for (const b of [-0.75, 0.85]) box(g, a, 1.5, b, 0.12, 2.2, 0.12, "#f4efe6"); awning(g, 3.7, 0.1, 4.4, 2.5, C.blue, C.cream, 8); cyl(g, -1.6, 3.8, -0.6, 0.07, 1.6, C.wood); box(g, -1.2, 4.9, -0.6, 0.75, 0.42, 0.04, C.tom);
    const f = grp(g, 1.5, -0.1, 0.25, 4); box(f, 0, 0.15, 0, 1.3, 0.62, 0.4, "#ff9a4a", 0, 0.2); box(f, -0.78, 0.1, 0, 0.34, 0.75, 0.14, "#ff7a35", 0, 0.05); box(f, 0, 0.68, 0, 0.5, 0.26, 0.12, "#ff7a35", 0, 0.05); for (const z of [-0.2, 0.2]) { box(f, 0.4, 0.46, z, 0.16, 0.18, 0.05, "#fff"); box(f, 0.43, 0.49, z * 1.12, 0.08, 0.1, 0.05, "#10222b"); }
    const r = ring(g, -1.95, 1, 0.98, 0.34, 0.11, "#f4efe6"); r.userData.k = 1; box(g, -0.35, 4.05, 0.35, 2.7, 0.95, 0.14, "#163a63"); sign(g, "FISH & CHIPS", -0.35, 4.52, 0.45, 2.55, 0.82, 0, "#ffe8c4", "#1f5590"); for (let i = 0; i < 5; i++) lantern(g, -1.9 + i * 0.95, 2.85, 1.35, i % 2 ? C.cream : C.sod, L); pool(g, 0, 2, 5, "#ffbe70", 0.55);
  },
  fry(g, L) { // smokehouse on a driftwood deck
    box(g, 0, 0, 0, 5.4, 0.2, 2.8, "#75492d"); for (let i = 0; i < 9; i++) box(g, -2.4 + i * 0.6, 0.2, -0.15, 0.56, 2.5, 2.2, i % 2 ? "#5f8f99" : "#6fa3ad"); const a = box(g, 0, 2.75, 0.52, 5.7, 0.16, 1.7, C.tom); a.rotation.x = 0.42; const b = box(g, 0, 2.75, -0.85, 5.7, 0.16, 1.7, C.tom); b.rotation.x = -0.42;
    box(g, -0.6, 1.05, 0.96, 3.2, 1.2, 0.08, "#ffd58a", 1.1); box(g, -0.6, 0.9, 1.25, 3.5, 0.12, 0.65, C.wood); for (let i = 0; i < 3; i++) { box(g, -1.7 + i * 1.1, 1.02, 1.25, 0.6, 0.28, 0.42, C.steel); box(g, -1.7 + i * 1.1, 1.26, 1.25, 0.5, 0.1, 0.32, C.sod, 0.8); }
    box(g, 1.85, 2.05, 1.05, 1.1, 0.06, 0.06, C.wood); for (let i = 0; i < 4; i++) { box(g, 1.5 + i * 0.25, 1.45, 1.05, 0.14, 0.55, 0.08, i % 2 ? "#a9c3c9" : "#d8c9a0", 0, 0.03); } cyl(g, 1.7, 2.9, -0.4, 0.26, 1.5, C.steel); cyl(g, 1.7, 4.4, -0.4, 0.4, 0.2, C.dark, 0, 0.1); cyl(g, -2.2, 0.2, 1.05, 0.32, 0.7, C.wood, 0, 0.32);
    box(g, -0.3, 3.05, 0.95, 3.5, 0.72, 0.1, "#163a63"); sign(g, "FRY HOUSE", -0.3, 3.41, 1.02, 3.3, 0.6, 0, "#ffe8c4", "#1f5590"); L.push([-0.6, 1.8, 1.6, 3, "#ffcf86"]); pool(g, 0, 2.4, 4, "#ffc676", 0.45);
  },
  cream(g, L) { // pastel parlour with a cone you can see from the beach
    box(g, 0, 0, 0, 5.4, 0.14, 3.4, "#ffb9cf"); for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) if ((i + k) % 2) box(g, -2.16 + i * 1.08, 0.14, -1.13 + k * 1.13, 1.06, 0.02, 1.1, "#fff3dc");
    box(g, 0, 0.14, -1.35, 5, 2.9, 0.3, C.mint); box(g, -0.4, 0.14, 0.7, 3.8, 1, 0.9, "#fff3dc", 0, 0.12); for (let i = 0; i < 8; i++) box(g, -2.05 + i * 0.47, 0.26, 1.13, 0.24, 0.75, 0.08, i % 2 ? C.pink : C.mint); box(g, -0.4, 1.14, 0.7, 4, 0.1, 1.05, C.steel);
    const S = ["#ff9fbd", "#8fe3d0", "#fff3dc", "#8a5836", "#ffcf5c", "#b79cf0"]; for (let i = 0; i < 6; i++) { cyl(g, -1.95 + i * 0.62, 1.24, 0.7, 0.24, 0.12, C.steel); ball(g, -1.95 + i * 0.62, 1.4, 0.7, 0.24, S[i]); }
    for (const x of [-2.4, 2.4]) box(g, x, 0.1, 1.4, 0.13, 3.1, 0.13, "#fff3dc"); awning(g, 3.2, 0.1, 5.4, 3.3, C.pink, C.cream, 10); const c = grp(g, 1.5, 0.1, 0, 3.3); cyl(c, 0, 0, 0, 0.12, 1.5, "#d99a4a", 0, 0.62, 14); ball(c, 0, 1.75, 0, 0.72, "#ff9fbd"); ball(c, 0.1, 2.35, 0, 0.55, "#fff3dc"); ball(c, 0.12, 2.92, 0, 0.17, C.tom, 0.9);
    for (let i = 0; i < 6; i++) { box(g, -2.3 + i * 0.92, 2.7, 1.55, 0.14, 0.2, 0.14, "#ffe2a0", 2.2); L.push([-2.3 + i * 0.92, 2.8, 1.6, 1.1, "#ffd0e0"]); } box(g, -0.7, 3.75, 0.1, 3, 0.95, 0.14, "#8a2f55"); sign(g, "ICE CREAM", -0.7, 4.22, 0.2, 2.85, 0.82, 0, "#fff3dc", "#d64c7e"); pool(g, 0, 2, 4.6, "#ffb0c8", 0.5);
  },
  prizes(g, L) { // a wall of plush toys and three rows of bottles
    box(g, 0, 0.1, -1, 6.2, 3.2, 0.5, "#7a2f45"); for (const s of [-1, 1]) box(g, s * 2.95, 0.1, 0.1, 0.3, 3.2, 2.6, C.tom); box(g, 0, 0, 0.1, 6.2, 0.14, 2.7, C.wood); box(g, 0, 0.14, 1.15, 5.6, 0.95, 0.4, C.cream); for (let i = 0; i < 7; i++) box(g, -2.4 + i * 0.8, 0.14, 1.36, 0.4, 0.93, 0.05, C.tom); box(g, 0, 1.09, 1.15, 5.8, 0.1, 0.6, C.wood);
    const S = ["#ff9fbd", "#8fe3d0", "#ffcf5c", "#6fb6ff", "#b79cf0", "#a3c644"]; for (let y = 0; y < 2; y++) for (let i = 0; i < 6; i++) { const x = -2.2 + i * 0.88, c = S[(i + y * 2) % 6]; box(g, x, 1.7 + y * 0.85, -0.6, 0.52, 0.55, 0.36, c, 0, 0.14); for (const e of [-0.17, 0.17]) { box(g, x + e, 2.2 + y * 0.85, -0.6, 0.16, 0.16, 0.14, c, 0, 0.04); box(g, x + e * 0.6, 1.98 + y * 0.85, -0.41, 0.07, 0.09, 0.03, "#10222b"); } }
    for (let i = 0; i < 9; i++) cyl(g, -2 + i * 0.5, 1.19, 1.05 + (i % 2) * 0.16, 0.09, 0.34, i % 3 ? "#8fe3d0" : C.sod, 0, 0.05); awning(g, 3.4, 0.3, 6.4, 2.6, C.tom, C.cream, 12); for (let i = 0; i < 8; i++) { const c = i % 2 ? C.sod : "#fff0c4"; box(g, -2.8 + i * 0.8, 2.85, 1.5, 0.18, 0.2, 0.16, c, 2.2); L.push([-2.8 + i * 0.8, 2.95, 1.55, 1.3, c]); }
    box(g, 0, 3.8, 0.4, 4, 1.1, 0.14, "#7d2413"); sign(g, "PRIZES", 0, 4.35, 0.5, 3.8, 0.95, 0, "#ffe8c4", "#c93718"); pool(g, 0, 2.6, 4.8, "#ffbe70", 0.5);
  },
  sushi(g, L) { // a black lacquer bar with a two-metre salmon nigiri on the roof
    box(g, 0, 0, 0, 4.7, 0.18, 2.6, "#3a2a22"); box(g, 0, 0.18, 0.2, 4.3, 1.15, 1.5, "#1c2430"); for (let i = 0; i < 8; i++) box(g, -1.9 + i * 0.54, 0.3, 0.96, 0.1, 0.9, 0.06, C.wood); box(g, 0, 1.33, 0.2, 4.6, 0.14, 1.8, C.wood); box(g, 0, 1.47, 0.7, 4.2, 0.08, 0.5, "#2a343b");
    for (let i = 0; i < 5; i++) { const x = -1.7 + i * 0.85; cyl(g, x, 1.55, 0.7, 0.25, 0.06, [C.tom, C.sod, C.mint][i % 3], 0, 0.28, 14); box(g, x, 1.61, 0.7, 0.28, 0.12, 0.16, "#fff"); box(g, x, 1.73, 0.7, 0.32, 0.07, 0.18, i % 2 ? "#ff8a5c" : "#e8455a"); }
    for (const a of [-2, 2]) for (const b of [-0.8, 0.9]) box(g, a, 1.4, b, 0.13, 2.2, 0.13, C.wood); box(g, 0, 3.55, 0, 5, 0.18, 2.8, "#1c2430"); box(g, 0, 3.73, 0, 4.4, 0.16, 2.2, C.tom); for (let i = 0; i < 4; i++) box(g, -1.5 + i * 1, 2.75, 1.05, 0.92, 0.8, 0.05, i % 2 ? "#c93718" : "#22406e");
    const n = grp(g, 0.95, -0.25, 0.3, 3.9); box(n, 0, 0, 0, 1.9, 0.7, 0.95, "#fff8ec", 0, 0.25); box(n, 0, 0.6, 0, 2.15, 0.38, 1.05, "#ff8a5c", 0, 0.18); for (let i = 0; i < 4; i++) box(n, -0.7 + i * 0.45, 0.96, 0, 0.09, 0.05, 0.9, "#ffd9c4").rotation.y = 0.3; box(n, 0, -0.02, 0, 0.35, 1.03, 1.1, "#16241c");
    box(g, -1.15, 3.85, 0.7, 2.1, 0.95, 0.14, "#10222b"); sign(g, "SUSHI", -1.15, 4.32, 0.8, 1.95, 0.8, 0, "#fff3dc", "#c93718"); for (let i = 0; i < 4; i++) lantern(g, -2.1 + i * 1.4, 2.95, 1.42, i % 2 ? "#ffe8c4" : C.tom, L); pool(g, 0, 2, 5, "#ff9a60", 0.5);
  },
  rice(g, L) { // steamers stacked to the roof
    crate(g, 5.4, "#8a3b3b", "#6d2c2f"); box(g, 0, 1.05, 1.31, 4.4, 1.6, 0.06, "#ffd58a", 1.1); box(g, 0, 0.85, 1.6, 4.8, 0.14, 0.75, C.wood); for (let k = 0; k < 4; k++) for (let i = 0; i < 2 + (k % 2) * 2; i++) { cyl(g, -1.7 + k * 1.1, 0.99 + i * 0.24, 1.6, 0.36, 0.2, "#d9a866", 0, 0.36, 16); cyl(g, -1.7 + k * 1.1, 1.17 + i * 0.24, 1.6, 0.39, 0.05, "#a8743f", 0, 0.39, 16); }
    awning(g, 3, 1.8, 5, 1.2, C.tom, C.cream, 10); for (const x of [-1.6, 1.7]) { cyl(g, x, 3.1, -0.4, 0.62, 0.75, C.steel, 0, 0.62, 18); cyl(g, x, 3.85, -0.4, 0.66, 0.2, "#fff3dc", 0, 0.3, 18); } box(g, 0, 3.42, 0.8, 3.6, 0.7, 0.1, "#10222b"); sign(g, "RICE ROOM", 0, 3.77, 0.87, 3.4, 0.6, 0, "#ffe8c4", "#8a2a22"); L.push([0, 1.9, 1.8, 3, "#ffcf86"]); pool(g, 0, 2.6, 4, "#ffc676", 0.45);
  },
  records(g, L) { // crates of vinyl and one that spins, almost
    box(g, 0, 0, 0, 5.4, 0.14, 3.4, "#2c3a52"); box(g, 0, 0.14, -1.45, 5.2, 3.2, 0.25, "#22406e"); const S = ["#f2502e", "#ffb23e", "#63d8b4", "#3b7fd0", "#f4efe6", "#ff7fa5", "#7a5cc0", "#a3c644"]; for (let y = 0; y < 2; y++) for (let i = 0; i < 6; i++) { box(g, -2.1 + i * 0.84, 1.5 + y * 0.85, -1.28, 0.7, 0.7, 0.06, S[(i * 3 + y * 5) % 8]); cyl(g, 0, 0, 0, 0.17, 0.03, i % 2 ? "#10222b" : "#fff3dc", 0, 0.17, 14).rotation.x = Math.PI / 2; g.children[g.children.length - 1].position.set(-2.1 + i * 0.84, 1.85 + y * 0.85, -1.24); }
    for (let k = 0; k < 3; k++) { const x = -1.8 + k * 1.45; box(g, x, 0.14, 0.75, 1.25, 0.8, 1.1, C.wood); for (let i = 0; i < 9; i++) { const q = box(g, x, 0.6, 0.33 + i * 0.105, 1.05, 0.62, 0.05, S[(i * 3 + k) % 8]); q.rotation.x = -0.18; } } box(g, 2.2, 0.14, 0.5, 0.8, 1, 1.5, "#1c2430"); cyl(g, 2.2, 1.14, 0.5, 0.36, 0.06, "#0d1114", 0, 0.36, 20); cyl(g, 2.2, 1.2, 0.5, 0.12, 0.02, C.sod, 1.2);
    for (const x of [-2.5, 2.5]) box(g, x, 0.1, 1.5, 0.13, 3.2, 0.13, C.steel); box(g, 0, 3.3, 0, 5.6, 0.16, 3.4, "#1c2430"); const v = grp(g, 1.75, 0.2, 0.2, 4.35); const d = cyl(v, 0, 0, 0, 1.05, 0.12, "#0d1114", 0, 1.05, 32); d.rotation.x = Math.PI / 2; d.position.set(0, 0, 0); for (const [r, c, e] of [[0.85, "#2c3a44", 0], [0.65, "#2c3a44", 0], [0.4, C.tom, 0]]) { const q = cyl(v, 0, 0, 0, r, 0.02, c, e, r, 28); q.rotation.x = Math.PI / 2; q.position.set(0, 0, 0.06 + (1 - r) * 0.04); }
    for (let i = 0; i < 7; i++) { const c = S[i]; box(g, -2.4 + i * 0.8, 3.1, 1.66, 0.6, 0.1, 0.08, c, 1.8); L.push([-2.4 + i * 0.8, 3.1, 1.75, 1.2, c]); } box(g, -0.8, 3.5, 0.3, 3.2, 1, 0.14, "#10222b"); sign(g, "RECORDS", -0.8, 4, 0.4, 3.05, 0.86, 0, "#ffb23e", "#22406e"); pool(g, 0, 2, 4.6, "#8ab6ff", 0.45);
  },
  karaoke(g, L) { // three private booths, zero sound proofing
    const S = ["#ff4fb8", "#63f0c8", "#ffb23e"]; box(g, 0, 0, 0, 6.4, 0.16, 2.8, "#1c2430"); for (let i = 0; i < 3; i++) { const x = -2.1 + i * 2.1, c = S[i]; box(g, x, 0.16, -0.2, 1.95, 2.75, 2.1, "#2c2440"); box(g, x, 0.35, 0.86, 1.6, 2.2, 0.06, c, 0.55); box(g, x, 0.4, 0.92, 0.42, 0.75, 0.05, "#141022"); box(g, x, 1.15, 0.92, 0.32, 0.34, 0.05, "#141022"); box(g, x + 0.3, 1, 0.92, 0.36, 0.12, 0.05, "#141022"); box(g, x, 1.85, 0.93, 0.9, 0.45, 0.05, "#fff3dc", 1.3); for (const s of [-0.93, 0.93]) box(g, x + s, 0.16, 0.9, 0.09, 2.75, 0.09, c, 1.9); box(g, x, 2.85, 0.9, 1.95, 0.09, 0.09, c, 1.9); L.push([x, 2.6, 1.2, 2.6, c], [x, 0.8, 1.2, 1.8, c]); pool(g, x, 2.4, 2.6, c, 0.45); }
    box(g, 0, 2.95, 0, 6.5, 0.16, 2.8, "#141022"); box(g, -0.6, 3.1, 0.7, 4.3, 1.15, 0.14, "#141022"); sign(g, "KARAOKE", -0.6, 3.68, 0.8, 4.1, 1, 0, "#63f0c8", "#3a1f52"); const m = grp(g, 2.4, 0.4, 0, 3.1); cyl(m, 0, 0, 0, 0.16, 0.95, C.steel, 0, 0.24).rotation.z = 0.35; ball(m, -0.32, 1.1, 0, 0.42, "#e9e2d6"); ring(m, -0.22, 0.82, 0, 0.3, 0.06, C.sod, 1).rotation.x = Math.PI / 2;
  },
};
// Where the person behind the counter stands: across, back, up. Stalls that are not listed run themselves.
export const STAFF = { noodle: [0, -1.15, 0], thrift: [2.35, -0.1, 0], stage: [0, -1, 0.86], taco: [0.9, 1.75, 0], boba: [0, -0.2, 0.9], fish: [0, -0.35, 1], cream: [-0.4, -0.45, 0], prizes: [0, 0.35, 0.14], sushi: [0, -0.95, 0.18], records: [2.2, -0.65, 0.14] };
export function stall(p, i, id) {
  const s = SPOTS[i], g = grp(p, s.x, s.z, s.ry), L = [];
  make[id](g, L); bake(g); g.updateMatrixWorld(true);
  const v = new T.Vector3();
  g.userData.bulbs = L.map((b) => { v.set(b[0], b[1], b[2]).applyMatrix4(g.matrixWorld); return [v.x, v.y, v.z, b[3], tint(b[4])]; });
  return g;
}
const ride = {
  bowl(b, i) { cyl(b, 0, 0.92, 0, 0.2, 0.24, C.cream, 0, 0.33); cyl(b, 0, 1.13, 0, 0.27, 0.05, i % 2 ? "#ffb23e" : "#ff6a3e", 0.9); },
  taco(b, i) { const t = cyl(b, 0, 0, 0, 0.3, 0.16, "#ffc95c", 0, 0.3, 16); t.rotation.x = Math.PI / 2; t.position.set(0, 1.12, 0); box(b, 0, 1.2, 0, 0.44, 0.16, 0.12, i % 2 ? C.tom : "#7fc24a"); },
  basket(b) { box(b, 0, 0.92, 0, 0.55, 0.2, 0.42, C.tom, 0, 0.05); for (let k = 0; k < 4; k++) box(b, -0.18 + k * 0.12, 1.05, (k % 2) * 0.12 - 0.06, 0.08, 0.26, 0.08, C.sod); },
  plate(b, i) { cyl(b, 0, 0.92, 0, 0.26, 0.07, [C.tom, C.sod, C.mint][i % 3], 0, 0.32, 14); box(b, 0, 0.99, 0, 0.34, 0.14, 0.2, "#fff"); box(b, 0, 1.13, 0, 0.38, 0.09, 0.22, "#ff8a5c"); },
};
export function conveyor(p, item) { // from the prep kitchen to the cart, with food that really rides along it
  const g = grp(p, -0.35, 4.9), L = 3.9;
  box(g, 0, 0.75, 0, L, 0.16, 1, "#2a343b"); for (const z of [-0.55, 0.55]) box(g, 0, 0.7, z, L, 0.3, 0.1, C.sod);
  for (let i = 0; i < 3; i++) for (const z of [-0.45, 0.45]) box(g, -1.6 + i * 1.6, 0, z, 0.14, 0.72, 0.14, C.steel);
  bake(g); g.userData.bowls = [];
  for (let i = 0; i < 4; i++) { const b = grp(g, 0, 0); ride[item](b, i); bake(b, false); g.userData.bowls.push(b); }
  return g;
}
export function ghost(p, i) { // the glowing outline that shows where the next stall goes
  const s = SPOTS[i], w = [0, 5.8, 5.8, 6.6, 7.2][i], d = [0, 3.4, 3.8, 3.4, 3.6][i], h = s.top - 1, g = grp(p, s.x, s.z, s.ry);
  const f = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: C.mint, transparent: true, opacity: 0.3, depthWrite: false })); f.rotation.x = -Math.PI / 2; f.position.y = 0.05; g.add(f);
  const e = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), new T.LineBasicMaterial({ color: "#a9ffe6", transparent: true, opacity: 0.8 })); e.position.y = h / 2 + 0.05; g.add(e);
  pool(g, 0, 0, 5, "#3fd0a6", 0.35); g.userData.fill = f; g.userData.edge = e; return g;
}
