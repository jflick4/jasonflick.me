// The raid: run while the guard looks away, freeze when they turn round, jump the cans, grab the crate, get home.
import { T, C, R, box, cyl, ball, ring, grp, sign, bake, pool, reseed, halos, wear } from "./kit.js";
import { building } from "./places.js";
import { makeFigures } from "./crowd.js";
export const LEN = 34;
const BRICK = ["#7b4a3c", "#46606d", "#5d4f72", "#37606a"];
const post = (g, L, x, c = "#ffb964") => { cyl(g, x, 0, -5.2, 0.09, 6, "#3b4a53"); box(g, x, 6, -4.9, 0.4, 0.16, 0.8, "#ffd08a", 2.4); L.push([x, 6, -4.6, 3.4, c]); pool(g, x, -2.6, 4, c, 0.45); };
const string = (g, L, y, z, cols, n = 40) => { for (let i = 0; i < n; i++) { const x = -8 + i * 1.3, h = y - Math.abs(Math.sin(i * Math.PI / 7)) * 0.9, c = cols[i % cols.length]; box(g, x, h, z, 0.18, 0.22, 0.18, c, 2); L.push([x, h + 0.1, z, 1.2, c]); } };
// Every place to raid: who owns it, what the crate holds, the colours, the weather and the scenery.
export const SITES = [
  { id: "kenji", name: "Kenji's lot", loot: "golden crate", text: "Bins, brick walls and a guard who never blinks.", sky: "#122833", floor: "#33424c", guard: "#f2502e", fall: null,
    build(g, L) {
      box(g, LEN / 2, 0, 5.5, 90, 0.03, 0.2, C.sod, 0.5); for (let i = 0; i < 9; i++) building(g, -14 + i * 8.4, -12, 7.4, 9 + (i * 7) % 11, 6, BRICK[i % 4]);
      for (let i = 0; i < 8; i++) { const x = 3 + i * 4; if (i % 2) { box(g, x, 0, -3.6, 1.6, 1.4, 1.2, "#2f8f86"); box(g, x, 1.4, -3.6, 1.7, 0.15, 1.3, "#1d5650"); box(g, x - 0.4, 1.55, -3.5, 0.5, 0.35, 0.5, "#e9e2d6", 0, 0.1); } else { box(g, x, 0, -3.8, 1.1, 1.1, 1.1, C.wood); box(g, x + 0.3, 1.1, -3.7, 0.9, 0.9, 0.9, "#b8743f"); } }
      for (let i = 0; i < 5; i++) post(g, L, i * 9 - 1); for (let i = 0; i < 14; i++) box(g, R() * 44 - 5, 0.01, R() * 7 - 1, 1 + R() * 2, 0.012, 0.6 + R(), "#3f505b");
      for (let i = 0; i < 4; i++) { const x = 6 + i * 9; box(g, x, 2.6, -8.7, 3.4, 0.9, 0.2, ["#f2502e", "#63d8b4", "#ffb23e", "#ff7fa5"][i], 0.9); box(g, x, 0, -8.8, 3, 2.4, 0.2, "#16232c"); } string(g, L, 5.6, -4.4, ["#ffd48a"]);
    } },
  { id: "docks", name: "Rosa's docks", loot: "crate of lobsters", text: "Container stacks, cranes and thick sea fog.", sky: "#1c3a48", floor: "#3c4a4e", guard: "#ffb23e", fall: "rain",
    build(g, L, move) {
      const S = ["#c8492c", "#2f7f9a", "#d8a13a", "#4a8a5a", "#6b5a8a"]; for (let i = 0; i < 12; i++) for (let y = 0; y < 1 + (i * 5) % 3; y++) { const c = S[(i + y * 2) % 5], x = -10 + i * 5.2; if (i % 4 === 3) continue; box(g, x, y * 2.5, -7, 4.8, 2.4, 2.4, c); for (let k = 0; k < 9; k++) box(g, x - 2.1 + k * 0.53, y * 2.5 + 0.15, -5.78, 0.12, 2.1, 0.06, "#1c2a33"); }
      box(g, LEN / 2, -0.4, -34, 130, 0.1, 46, "#17566a"); for (let i = 0; i < 3; i++) { const x = 2 + i * 15; for (const a of [-1.6, 1.6]) for (const b of [-14, -11]) box(g, x + a, 0, b, 0.4, 13, 0.4, C.tom); box(g, x, 13, -11, 1.2, 0.8, 15, C.tom); box(g, x, 13.8, -12.5, 1.6, 1.4, 1.6, "#e9e2d6"); L.push([x, 14, -4, 3, "#ff4a3a"]); cyl(g, x, 7, -5.5, 0.05, 6, "#1c2a33"); }
      for (let i = 0; i < 7; i++) { cyl(g, 1 + i * 5.4, 0, -3.7, 0.5, 1.2, i % 2 ? "#2f7f9a" : "#d8a13a"); cyl(g, 1.9 + i * 5.4, 0, -3.9, 0.5, 1.2, "#4b6170"); cyl(g, 3.4 + i * 5.4, 0, 4.6, 0.3, 0.6, "#1c2a33", 0, 0.4); } for (let i = 0; i < 5; i++) post(g, L, i * 9 + 2, "#ffe0a0"); box(g, LEN / 2, 0, 5.6, 90, 0.2, 0.4, C.sod);
      const ship = grp(g.parent, 40, -30); box(ship, 0, 0, 0, 26, 3.4, 5, "#7d2413"); box(ship, -9, 3.4, 0, 5, 4, 4, "#e9e2d6"); for (let i = 0; i < 4; i++) box(ship, -10.6 + i * 1.1, 5.6, 2.02, 0.7, 0.7, 0.05, "#ffd58a", 1.3); for (let i = 0; i < 5; i++) box(ship, -4 + i * 3.4, 3.4, 0, 3.1, 2 + (i % 2) * 2, 3.6, S[i]); bake(ship, false); move.push((t) => { ship.position.x = 60 - ((t * 1.6) % 110); ship.position.y = Math.sin(t * 0.7) * 0.2; });
    } },
  { id: "roofs", name: "Dez on the rooftops", loot: "safe full of cash", text: "Forty floors up. The moon is not on your side.", sky: "#1b2350", floor: "#4a4f5c", guard: "#7a5cc0", fall: null,
    build(g, L, move) {
      box(g, LEN / 2, -0.02, -6, 90, 0.9, 0.5, "#6b3a30"); box(g, LEN / 2, -0.02, 6.4, 90, 0.4, 0.5, "#6b3a30"); for (let i = 0; i < 17; i++) building(g, -26 + i * 5.6, -20 - (i % 3) * 7, 5, 24 + (i * 11) % 17, 5, BRICK[i % 4], -26, 0.4);
      const moon = cyl(g, 24, 0, 0, 5, 0.2, "#fff6d8", 1.25, 5, 40); moon.rotation.x = Math.PI / 2; moon.position.set(24, 19, -48); L.push([24, 19, -47, 34, "#6a78c8"]);
      for (let i = 0; i < 6; i++) { const x = 1 + i * 6; if (i % 3 === 0) { box(g, x, 0, -3.9, 2, 1.3, 1.5, C.steel); cyl(g, x, 1.3, -3.9, 0.5, 0.12, "#28343c"); for (let k = 0; k < 4; k++) box(g, x - 0.7 + k * 0.46, 0.2, -3.12, 0.12, 0.9, 0.05, "#46545d"); } else if (i % 3 === 1) { for (const a of [-0.7, 0.7]) for (const b of [-4.6, -3.4]) box(g, x + a, 0, b, 0.12, 1.8, 0.12, C.wood); cyl(g, x, 1.8, -4, 1.15, 2, "#6a4a35"); cyl(g, x, 3.8, -4, 1.25, 0.8, "#3d2f25", 0, 0.05); } else { box(g, x, 0, -4, 1.8, 2.4, 1.6, "#5f6f78"); box(g, x, 0, -3.17, 0.9, 1.9, 0.05, "#ffd58a", 1); L.push([x, 1.4, -2.9, 2.6, "#ffcf86"]); pool(g, x, -2, 2.6, "#ffc676", 0.5); } }
      for (const [x, s, c] of [[9, "NOODLES 24H", C.tom], [29, "HOTEL", "#2f8f86"]]) { box(g, x, 0.9, -7, 0.25, 4, 0.25, C.steel); box(g, x + 4, 0.9, -7, 0.25, 4, 0.25, C.steel); sign(g, s, x + 2, 5.4, -6.8, 6.4, 2, 0, "#fff3dc", c); L.push([x + 2, 5.4, -6.5, 7, c]); } string(g, L, 4.6, -4.8, ["#ffd48a", "#ff9a5c"]);
      const heli = grp(g.parent); box(heli, 0, 0, 0, 2.4, 1, 1, "#22313c", 0, 0.3); box(heli, -2, 0.4, 0, 2, 0.25, 0.25, "#22313c"); box(heli, 1, -0.1, 0, 0.3, 0.3, 0.6, "#fff0c4", 2.4); box(heli, 0, 1.15, 0, 4.4, 0.05, 0.2, "#8fa3ad"); bake(heli, false); move.push((t) => { heli.position.set(((t * 5) % 110) - 40, 12 + Math.sin(t) * 0.6, -16); });
    } },
  { id: "garden", name: "Auntie Lin's garden", loot: "jade dragon", text: "Lanterns, blossom and very squeaky bridges.", sky: "#3a2348", floor: "#4c5a48", guard: "#c9313a", fall: "petals",
    build(g, L) {
      box(g, LEN / 2, 0, 0, 90, 0.04, 3.4, "#8d8478"); for (let i = 0; i < 46; i++) box(g, -9 + i * 1.1, 0.03, (i % 3 - 1) * 1.05, 0.9, 0.04, 0.9, i % 2 ? "#a39a8c" : "#7f776c");
      for (let i = 0; i < 5; i++) { const x = 1 + i * 8.5; for (const a of [-1.7, 1.7]) cyl(g, x + a, 0, -3.4, 0.2, 4.3, "#c9313a"); box(g, x, 4.2, -3.4, 5.2, 0.32, 0.5, "#1c2a33"); box(g, x, 3.4, -3.4, 4.2, 0.25, 0.3, "#c9313a"); for (const a of [-0.8, 0.8]) { cyl(g, x + a, 2.55, -3.4, 0.28, 0.6, "#ff5a3a", 1.4, 0.28, 10); L.push([x + a, 2.85, -3.3, 2.4, "#ff7a4a"]); } pool(g, x, -2.2, 3, "#ff8a4a", 0.5); }
      for (let i = 0; i < 10; i++) { const x = -7 + i * 5.6, z = -8 - (i % 2) * 3; cyl(g, x, 0, z, 0.35, 3, "#4a2f2a"); for (let k = 0; k < 6; k++) ball(g, x + Math.sin(k * 2.3) * 1.5, 3.5 + (k % 3) * 0.8, z + Math.cos(k * 2.3) * 1.1, 1.15, ["#ff9fc0", "#ffc4d8", "#f27fa8"][k % 3]); }
      for (const x of [6, 30]) for (let k = 0; k < 4; k++) { const w = 8 - k * 1.7; box(g, x, k * 2.8, -17, w - 1.4, 2.4, 4, "#7d2f33"); box(g, x, k * 2.8 + 0.5, -14.96, w - 2.6, 1.3, 0.06, "#ffd58a", 1.1); box(g, x, k * 2.8 + 2.4, -17, w, 0.4, 5.4, "#1f3a3f"); L.push([x - w / 2, k * 2.8 + 2.4, -14.4, 1.7, "#ffcf86"], [x + w / 2, k * 2.8 + 2.4, -14.4, 1.7, "#ffcf86"]); }
      for (let i = 0; i < 6; i++) { const x = 3 + i * 6; box(g, x, 0, 4.4, 0.6, 0.7, 0.6, "#8d8478"); box(g, x, 0.7, 4.4, 0.45, 0.4, 0.45, "#ffe2a0", 1.5); box(g, x, 1.1, 4.4, 0.95, 0.2, 0.95, "#6f675c"); L.push([x, 0.9, 4.6, 1.6, "#ffd48a"]); }
    } },
  { id: "yard", name: "Big Al's train yard", loot: "strongbox", text: "Snow, freight trains and frozen toes.", sky: "#24405a", floor: "#8fa6b6", guard: "#3b7fd0", fall: "snow",
    build(g, L, move) {
      box(g, LEN / 2, 0, 0, 90, 0.05, 3.2, "#7f97a8"); for (const z of [-8.6, -6.6]) box(g, LEN / 2, 0.1, z, 120, 0.16, 0.16, "#5a6670"); for (let i = 0; i < 40; i++) box(g, -20 + i * 2, 0.02, -7.6, 0.4, 0.1, 3.2, "#5b4636");
      for (let i = 0; i < 9; i++) building(g, -14 + i * 8.4, -19, 7.4, 7 + (i * 5) % 9, 6, ["#5d4f72", "#46606d"][i % 2], 0, 0.45); for (let i = 0; i < 9; i++) box(g, -14 + i * 8.4, 7.3 + (i * 5) % 9, -19, 7.9, 0.4, 6.5, "#eef6fa");
      for (let i = 0; i < 7; i++) { const x = 1 + i * 5.6; if (i % 2) { box(g, x, 0, -3.7, 1.4, 1.3, 1.2, C.wood); box(g, x, 1.3, -3.7, 1.5, 0.2, 1.3, "#f4fafc", 0, 0.08); } else { cyl(g, x, 0, -4, 0.22, 0.8, "#4a2f2a"); for (let k = 0; k < 3; k++) { cyl(g, x, 0.7 + k * 0.9, -4, 1.3 - k * 0.33, 1.2, "#2f6a52", 0, 0.05, 9); cyl(g, x, 1.35 + k * 0.9, -4, 0.75 - k * 0.2, 0.56, "#eef6fa", 0, 0.03, 9); } } }
      for (let i = 0; i < 4; i++) { const x = 5 + i * 9.5, c = i % 2 ? "#ff4a3a" : "#5fe08a"; cyl(g, x, 0, -5.4, 0.1, 4.4, "#3b4a53"); box(g, x, 4, -5.3, 0.5, 1, 0.4, "#1c2a33"); box(g, x, 4.5, -5.07, 0.26, 0.26, 0.06, c, 2.4); L.push([x, 4.6, -5, 3.2, c]); pool(g, x, -4, 2.6, c, 0.4); } for (let i = 0; i < 5; i++) { box(g, i * 9 - 1, 0, 5.2, 2.6 + (i % 2), 0.45, 1.1, "#f4fafc", 0, 0.2); post(g, L, i * 9 - 1); }
      const tr = grp(g.parent, 0, -7.6); for (let i = 0; i < 6; i++) { const x = -i * 9.4; box(tr, x, 0.7, 0, 8.8, i ? 2.4 + (i % 2) : 3.4, 2.6, i ? ["#c8492c", "#d8a13a", "#4a8a5a"][i % 3] : "#22406e", 0, 0.2); box(tr, x, 0.3, 0, 8.4, 0.5, 2, "#1c2a33"); if (!i) { box(tr, 4.42, 1.4, 0, 0.08, 0.5, 1.4, "#fff0c4", 2.6); box(tr, 1, 2.6, 1.32, 5, 0.9, 0.05, "#ffd58a", 1.2); } } bake(tr, false); pool(tr, 8, 0, 6, "#ffe9b8", 0.6, 0.3); move.push((t) => { tr.position.x = ((t * 17) % 260) - 70; });
    } },
];
// What makes tonight different. mult is what it does to the prize.
export const TWISTS = [
  { id: "none", name: "Quiet night", text: "Nothing unusual. Suspicious.", mult: 1 },
  { id: "dog", name: "Guard dog", text: "It chases you home. If it catches you, it eats part of the loot.", mult: 1.25 },
  { id: "dark", name: "Power cut", text: "Lights out. You only see what the torch sees. Worth 40% more.", mult: 1.4 },
  { id: "jumpy", name: "Jumpy guard", text: "Shorter looks, but a lot more of them. Worth 30% more.", mult: 1.3 },
];
function weather(scene, kind) {
  if (!kind) return null; const n = kind === "rain" ? 500 : 260, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([Math.random() * 60 - 30, Math.random() * 20, Math.random() * 26 - 16], i * 3);
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(a, 3)); const f = { rain: [24, 1, 0.2, "#a9d4e6"], snow: [1.6, 0.8, 0.34, "#ffffff"], petals: [1.3, 1.6, 0.42, "#ffb4cf"] }[kind];
  const m = new T.PointsMaterial({ color: f[3], size: f[2], transparent: true, opacity: 0.85, depthWrite: false }), p = new T.Points(g, m); p.frustumCulled = false; scene.add(p);
  return (dt, x, t) => { for (let i = 0; i < n; i++) { a[i * 3 + 1] -= f[0] * dt; a[i * 3] += Math.sin(t + i) * f[1] * dt; if (a[i * 3 + 1] < 0) a[i * 3 + 1] += 20; } p.position.x = x; g.attributes.position.needsUpdate = true; };
}
export function raid({ site = 0, twist = 0, crew = null, figMat = null, say = () => {} } = {}) {
  wear(null); const S = SITES[site], W = TWISTS[twist], dark = W.id === "dark", scene = new T.Scene(), dim = dark ? 0.28 : 1; scene.background = new T.Color(S.sky).multiplyScalar(dark ? 0.35 : 1); scene.fog = new T.Fog(scene.background, dark ? 30 : 45, S.id === "docks" ? 72 : 100);
  scene.add(new T.HemisphereLight("#a9d4e6", "#3b3040", 1.7 * dim)); const sun = new T.DirectionalLight("#b9dcf0", 1.6 * dim); sun.position.set(-8, 16, 12); scene.add(sun);
  reseed(21); const g = grp(scene), L = [], move = []; box(g, LEN / 2, -0.5, 0, 90, 0.5, S.id === "roofs" ? 13 : S.id === "docks" ? 22 : 60, S.floor); S.build(g, L, move); bake(g, false);
  if (S.id !== "roofs") sign(g, S.name.toUpperCase(), LEN - 1, 5.6, -4.7, 7, 1.3, 0, "#63d8b4", "#10233d"); pool(g, -3, 0, 4, "#63d8b4", 0.6); const glowing = dark ? null : halos(scene, L);
  const crate = grp(scene, LEN + 0.6, 0); box(crate, 0, 0, 0, 1.2, 1, 1.2, "#ffb23e", 1, 0.08); box(crate, 0, 0.42, 0, 1.26, 0.18, 1.26, "#7d2413"); bake(crate, false); const halo = pool(scene, LEN + 0.6, 0, 3, "#ffc65a", 0.7);
  const fig = makeFigures(scene, 2, figMat); fig.dress(0, { pants: "#14181c", shirt: "#22313c", skin: "#d79a6c", hair: "#14181c", item: "#ffb23e", ...crew }); fig.dress(1, { pants: "#22313c", shirt: S.guard, skin: "#9b623e", hair: S.guard, item: "#fff" });
  const cone = new T.Mesh(new T.ConeGeometry(6, 26, 28, 1, true).translate(0, -13, 0).rotateZ(-Math.PI / 2), new T.MeshBasicMaterial({ color: "#fff0b8", transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending })); scene.add(cone);
  const beam = pool(scene, 0, 0, 9, "#fff0b8", 0.5, 0.09), torch = new T.PointLight("#ffe9b8", 0, 22, 1.2); if (dark) scene.add(torch);
  // tin cans to jump over, and loot bags: some on the ground, some only a jump can reach
  const cans = [], bags = []; for (let i = 0; i < 4; i++) { const q = grp(scene, 7 + i * 6.6 + Math.random() * 2.4, 0); for (const [x, y] of [[-0.24, 0], [0.24, 0], [0, 0.42]]) { const k = grp(q, x, 0, 0, y); cyl(k, 0, 0, 0, 0.2, 0.4, C.steel, 0, 0.2, 12); cyl(k, 0, 0.1, 0, 0.21, 0.2, i % 2 ? C.tom : C.mint, 0, 0.21, 12); bake(k, false); } cans.push({ x: q.position.x, g: q, hit: 0 }); }
  for (let i = 0; i < 6; i++) { const up = i % 3 === 1, x = up ? cans[(i - 1) / 3 * 2].x : 4.4 + i * 5.1, q = grp(scene, x, 0, 0, up ? 2.3 : 0.35); ball(q, 0, 0.3, 0, 0.36, "#ffcf4a", 0.95); cyl(q, 0, 0.55, 0, 0.12, 0.24, "#b87410", 0, 0.2); bake(q, false); pool(q, 0, 0, 1.1, "#ffc65a", 0.7, up ? -2.2 : -0.28); bags.push({ x, up, g: q, got: false }); }
  let dog = null; if (W.id === "dog") { dog = grp(scene, LEN + 9, 0.5); const d = grp(dog); box(d, 0, 0.45, 0, 1.15, 0.5, 0.46, "#8a5836", 0, 0.12); box(d, -0.72, 0.75, 0, 0.5, 0.46, 0.42, "#8a5836", 0, 0.1); box(d, -1.03, 0.76, 0, 0.24, 0.22, 0.26, "#3a2418", 0, 0.05); for (const z of [-0.16, 0.16]) { box(d, -0.62, 1.16, z, 0.14, 0.24, 0.1, "#3a2418"); box(d, -0.98, 1.02, z * 0.8, 0.04, 0.09, 0.08, "#fff3dc", 1); } box(d, 0.66, 0.85, 0, 0.34, 0.12, 0.12, "#3a2418").rotation.z = 0.6; box(d, -0.45, 0.7, 0, 0.12, 0.32, 0.5, C.tom); bake(d, false); dog.userData.legs = [-0.4, 0.4].map((x) => { const l = grp(dog, x, 0, 0, 0.5); for (const z of [-0.15, 0.15]) box(l, 0, -0.5, z, 0.15, 0.55, 0.13, "#74462a"); bake(l, false); return l; }); }
  const fall = weather(scene, S.fall), cam = new T.PerspectiveCamera(30, 1, 0.1, 200), jumpy = W.id === "jumpy" ? 0.55 : 1;
  const s = { x: 0, y: 0, vy: 0, back: false, time: 60, look: false, warn: false, t: 2.5, run: false, over: "", ph: 0, turn: 0, bags: 0, bitten: false, dogX: LEN + 9, clock: 0, noise: 0 };
  return {
    scene, cam, s, site: S, twist: W, bagsTotal: bags.length, get loot() { return W.mult * (1 + 0.08 * s.bags) * (s.bitten ? 0.7 : 1); },
    jump() { if (!s.over && s.y === 0) { s.vy = 8.4; s.y = 0.01; say("jump"); } },
    step(dt) {
      s.clock += dt; const dir = s.back ? -1 : 1, air = s.y > 0;
      if (!s.over) {
        s.time -= dt; s.t -= dt; s.noise = Math.max(0, s.noise - dt);
        if (!s.look && s.t < 0.65) s.warn = true;
        if (s.t < 0) { s.look = !s.look; s.warn = false; s.t = (s.look ? 0.9 + Math.random() * 1.1 : 1.6 + Math.random() * 2.2) * jumpy; if (!s.look) s.t = Math.max(1.05, s.t); s.grace = 0.22; }
        s.grace = Math.max(0, (s.grace || 0) - dt); const was = s.x;
        if (s.run || air) { s.x += dt * 5.2 * dir; s.ph += dt * 15; if (s.look && !s.grace) s.over = "caught"; }
        if (air) { s.y += s.vy * dt; s.vy -= 27 * dt; if (s.y <= 0) { s.y = 0; s.vy = 0; } }
        for (const c of cans) if (!c.hit && (was - c.x) * (s.x - c.x) <= 0 && was !== s.x && s.y < 0.45) { c.hit = 0.01; c.dir = dir; s.noise = 1.2; say("cans"); if (!s.look) { s.warn = true; s.t = Math.min(s.t, 0.55); } }
        for (const b of bags) if (!b.got && Math.abs(s.x - b.x) < 0.6 && (!b.up || s.y > 0.5)) { b.got = true; s.bags++; say("bag"); }
        if (dog && s.back && !s.bitten) { if (!s.look) s.dogX -= dt * 4.3; if (s.dogX - s.x < 1) { s.bitten = true; say("bark"); } }
        if (!s.back && s.x >= LEN - 0.6) { s.back = true; say("bag"); if (dog) say("bark"); } if (s.back && s.x <= 0) s.over = "won"; if (s.time <= 0) s.over = s.over || "late";
      }
      const want = s.look ? 1 : s.warn ? 0.35 : 0; s.turn += (want - s.turn) * Math.min(1, dt * 14);
      const gx = s.x + (s.back ? -13 : 13), face = s.back ? 1 : -1; // the guard keeps ahead of you and swings the torch round
      const gX = Math.max(-6, Math.min(LEN + 5, gx)), a = face * Math.PI / 2 + (1 - s.turn) * Math.PI, moving = (s.run || air) && !s.over;
      fig.pose(0, s.x, s.y, 0, s.back ? -Math.PI / 2 : Math.PI / 2, { phase: s.ph, swing: moving ? 1.2 : 0, hop: s.run && !air ? Math.abs(Math.sin(s.ph)) * 0.09 : 0, item: s.back, arms: s.over === "caught" ? 1 : air && !s.back ? 0.5 : 0 });
      fig.pose(1, gX, 0, -1.7, a, { phase: 0, arms: s.over === "caught" ? 0.8 : 0, hop: s.noise > 0.8 ? Math.sin((1.2 - s.noise) * 7.8) * 0.4 : 0 }); fig.flush();
      cone.visible = s.turn > 0.6; cone.position.set(gX, 1.4, -1.7); cone.rotation.y = face > 0 ? Math.PI : 0; cone.material.color.set(s.over === "caught" ? "#ff5a36" : "#fff0b8"); beam.visible = cone.visible; beam.position.x = gX + face * 11; if (dark) { torch.position.set(cone.visible ? gX + face * 9 : gX - face * 5, 3, 1.5); torch.intensity = 60; }
      if (s.back) { crate.position.set(s.x - 0.1, 2.1 + s.y + Math.abs(Math.sin(s.ph)) * 0.08, 0); crate.scale.setScalar(0.62); halo.position.x = s.x; } else crate.rotation.y += dt;
      for (const c of cans) if (c.hit && c.hit < 1.2) { c.hit += dt; const u = c.hit; c.g.children.forEach((k, i) => { k.position.set((i - 1) * 0.24 + c.dir * u * (1.6 + i * 0.7), Math.max(0.2, 0.3 + u * 3.4 - u * u * 6 + (i === 2 ? 0.3 : 0)), (i - 1) * u * 1.1); k.rotation.z = -c.dir * Math.min(u * 9, 7.85); }); }
      for (const b of bags) { if (b.got) { b.g.scale.multiplyScalar(Math.max(0, 1 - dt * 12)); b.g.position.y += dt * 6; } else { b.g.rotation.y += dt * 2.4; b.g.position.y = (b.up ? 2.3 : 0.35) + Math.sin(s.clock * 3 + b.x) * 0.1; } }
      if (dog) { const go = s.back && !s.look && !s.bitten && !s.over; dog.visible = s.back; dog.position.set(s.dogX, go ? Math.abs(Math.sin(s.clock * 11)) * 0.2 : 0, 0.5); dog.userData.legs.forEach((l, i) => { l.rotation.z = go ? Math.sin(s.clock * 16 + i * 2.6) * 0.8 : 0; }); }
      move.forEach((f) => f(s.clock)); if (fall) fall(dt, cam.userData.x || 0, s.clock); if (glowing) glowing.material.uniforms.t.value = s.clock;
      const cx = s.x + (s.back ? -4 : 4); cam.userData.x = (cam.userData.x ?? cx) + (cx - (cam.userData.x ?? cx)) * Math.min(1, dt * 3);
    },
    view(aspect, px) { const d = aspect > 1.2 ? 24 : 38; if (glowing) glowing.material.uniforms.px.value = px * 0.8; cam.aspect = aspect; const x = cam.userData.x || 4; cam.position.set(x - 3, d * 0.36, d); cam.lookAt(x, aspect > 1.2 ? 2.7 : 1, 0); cam.updateProjectionMatrix(); },
    end() { fig.remove(); },
  };
}
