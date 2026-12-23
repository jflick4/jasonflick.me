// The block: up to eight real lots around a square, drawn from the little that the server knows about each one.
import { T, C, R, reseed, box, cyl, ball, grp, bake, pool, halos, dispose, wear } from "./kit.js";
import { SPOTS, stall, conveyor } from "./stalls.js";
import { festoon, building } from "./places.js";
import { makeFigures } from "./crowd.js";
import { effects } from "./fx.js";
import { look, skinOf } from "./skins.js";
import { PLACES, STOCK } from "./economy.js";
export const GAP = 35;
// Eight seats around the square in the middle.
export const SEAT = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => ({ x: x * GAP, z: z * GAP }));
const DECK = [0.05, 3.4, 0.9, 0.3], ROOFS = ["#7b4a3c", "#46606d", "#5d4f72", "#37606a"], ON = [0, 1, 2, 3, 4];
function deck(g, place, L) { // what a lot stands on, by how far its owner has got
  if (place === 0) { box(g, 0, -0.4, 0, 24, 0.42, 24, "#4a5a64"); box(g, 0, 0, 0, 23, 0.04, 23, "#3a4a55"); for (let i = 0; i < 7; i++) { box(g, -9.5 + i * 3.1, 0.04, 9.2, 0.12, 0.012, 3.2, "#c9d2cf"); box(g, 9.2, 0.04, -9.5 + i * 3.1, 3.2, 0.012, 0.12, "#c9d2cf"); } for (let i = 0; i < 9; i++) { box(g, -11 + i * 2.75, 0, -11.3, 0.12, 1.6, 0.12, C.steel); box(g, -11.3, 0, -11 + i * 2.75, 0.12, 1.6, 0.12, C.steel); } box(g, 0, 1.4, -11.3, 22, 0.08, 0.06, C.steel); box(g, -11.3, 1.4, 0, 0.06, 0.08, 22, C.steel); }
  if (place === 1) { box(g, 0, -3.5, 0, 24, 3.4, 24, "#7b4a3c"); box(g, 0, -0.1, 0, 23, 0.12, 23, "#454f57"); for (const s of [-1, 1]) { box(g, 0, 0, s * 11.8, 24, s < 0 ? 1 : 0.45, 0.4, "#5b3a30"); box(g, s * 11.8, 0, 0, 0.4, s < 0 ? 1 : 0.45, 24, "#5b3a30"); } for (let a = -10.5; a < 11; a += 2.1) { const q = R() < 0.5, r = R() < 0.5; box(g, a, -2.5, 12.02, 1.1, 1.3, 0.06, q ? "#ffcf7d" : "#1a2a35", q ? 0.9 : 0); box(g, 12.02, -2.5, a, 0.06, 1.3, 1.1, r ? "#ffcf7d" : "#1a2a35", r ? 0.9 : 0); } cyl(g, -9.4, 0, 9, 1.2, 2.2, "#6a4a35"); cyl(g, -9.4, 2.2, 9, 1.35, 0.8, "#3d2f25", 0, 0.05); }
  if (place === 2) { box(g, 0, -0.95, 0, 27, 0.12, 27, "#1a6a86", 0.8); for (let i = 0; i < 13; i++) box(g, -11.1 + i * 1.85, -0.2, 0, 1.75, 0.23, 24, i % 3 ? "#8a5836" : "#75492d"); for (const a of [-11, 0, 11]) for (const b of [-11, 0, 11]) cyl(g, a, -1, b, 0.35, 0.9, "#4a2f20"); for (let i = 0; i < 9; i++) { box(g, -11.8, 0, -11 + i * 2.75, 0.14, 1.1, 0.14, "#e9e2d6"); box(g, -11 + i * 2.75, 0, -11.8, 0.14, 1.1, 0.14, "#e9e2d6"); } box(g, -11.8, 1.05, 0, 0.12, 0.1, 24, "#e9e2d6"); box(g, 0, 1.05, -11.8, 24, 0.1, 0.12, "#e9e2d6"); }
  if (place === 3) { box(g, 0, -0.35, 0, 24, 0.36, 24, "#77878d"); for (let i = 0; i < 11; i++) { box(g, -10.5 + i * 2.1, 0.01, 0, 0.06, 0.012, 23, "#5f6f76"); box(g, 0, 0.01, -10.5 + i * 2.1, 23, 0.012, 0.06, "#5f6f76"); } box(g, 0, 0.01, 11.4, 24, 0.02, 0.6, C.sod, 0.7); for (const s of [0, 1]) { const w = grp(g, 0, 0, s ? Math.PI / 2 : 0); box(w, 0, 0, -11.8, 24, 3.4, 0.5, "#cfdcd7"); box(w, 0, 2.3, -11.5, 24, 0.6, 0.1, "#2f8f86"); box(w, 0, 3.4, -11.7, 9, 0.2, 0.5, "#eafff6", 1.8); } L.push([-6, 3.6, -11.4, 4, "#c9f5e6"], [-11.4, 3.6, -6, 4, "#c9f5e6"]); }
}
export function makeBlock(calm) {
  const scene = new T.Scene(); scene.background = new T.Color("#14303a"); scene.fog = new T.Fog("#14303a", 90, 230);
  scene.add(new T.HemisphereLight("#a9d4e6", "#3b3040", 1.6)); const moon = new T.DirectionalLight("#c4e2f2", 1.9); moon.position.set(14, 30, 6); scene.add(moon);
  const L0 = [], base = grp(scene); reseed(11);
  box(base, 0, -1.2, 0, 300, 0.75, 300, "#1d2b34"); for (const s of [-0.5, 0.5]) for (let i = -14; i < 15; i++) if (Math.abs(((i * 5 + 175) % GAP) - GAP / 2) > 3) { box(base, i * 5, -0.44, s * GAP, 2.2, 0.03, 0.22, C.sod, 0.5); box(base, s * GAP, -0.44, i * 5, 0.22, 0.03, 2.2, C.sod, 0.5); }
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { box(base, a * GAP, -0.6, b * GAP, 26.5, 0.24, 26.5, "#5b6c76"); for (const s of [-1, 1]) { const x = a * GAP + s * 12.9, z = b * GAP + s * 12.9; cyl(base, x, -0.4, z, 0.09, 5, "#3b4a53"); box(base, x, 4.6, z, 0.7, 0.18, 0.7, "#ffd08a", 2.4); L0.push([x, 4.6, z, 3, "#ffb964"]); pool(base, x, z, 4.5, "#ffab50", 0.4, -0.3); } }
  for (let i = 0; i < 9; i++) { building(base, -58 + i * 14, -62 - (i % 3) * 5, 11, 15 + (i * 13) % 26, 9, ROOFS[i % 4], -0.5); building(base, -62 - (i % 3) * 5, -58 + i * 14, 9, 13 + (i * 17) % 28, 11, ROOFS[(i + 1) % 4], -0.5); }
  // the square: a round fountain, trees, benches and the party board
  cyl(base, 0, -0.4, 0, 11.6, 0.5, "#6f7f78", 0, 11.6, 40); cyl(base, 0, 0.1, 0, 10.8, 0.06, "#4d7a55", 0, 10.8, 40); cyl(base, 0, 0.12, 0, 6.4, 0.08, "#a39a8c", 0, 6.4, 36); cyl(base, 0, 0.2, 0, 3.4, 0.9, "#8d9ca3", 0, 3.6, 28); cyl(base, 0, 1, 0, 3.1, 0.12, "#5fd0e8", 1, 3.1, 28); cyl(base, 0, 1, 0, 0.35, 2.2, "#8d9ca3"); cyl(base, 0, 3, 0, 1.4, 0.3, "#8d9ca3", 0, 1.7, 20); cyl(base, 0, 3.25, 0, 1.4, 0.1, "#8fe8f5", 1.1, 1.4, 20);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.39, x = Math.cos(a) * 8.8, z = Math.sin(a) * 8.8; cyl(base, x, 0.1, z, 0.28, 2, "#4a2f2a"); for (let k = 0; k < 4; k++) ball(base, x + Math.sin(k * 2.3) * 0.8, 2.7 + (k % 2) * 0.7, z + Math.cos(k * 2.3) * 0.8, 0.95, ["#3f8f6a", "#57a878"][k % 2]); const b = grp(base, Math.cos(a + 0.39) * 5.6, Math.sin(a + 0.39) * 5.6, -a - 0.39 + Math.PI / 2, 0.2); box(b, 0, 0.35, 0, 1.6, 0.12, 0.5, C.wood); for (const s of [-0.6, 0.6]) box(b, s, 0, 0, 0.12, 0.36, 0.4, C.steel); }
  bake(base, false); L0.push([0, 3.4, 0, 6, "#7fe0f0"]); pool(base, 0, 0, 9, "#6fd8ea", 0.35, 0.25);
  const glowRing = new T.Mesh(new T.RingGeometry(12.6, 13.3, 4, 1, Math.PI / 4), new T.MeshBasicMaterial({ color: C.mint, transparent: true, opacity: 0.9, side: T.DoubleSide, depthWrite: false })); glowRing.rotation.x = -Math.PI / 2; glowRing.scale.setScalar(1.36); glowRing.position.y = -0.3; glowRing.visible = false; scene.add(glowRing);
  const cars = ["#d8a13a", "#3b7fd0", "#e9e2d6", "#c93718"].map((c) => { const g = grp(scene); box(g, 0, 0.35, 0, 4, 0.75, 1.8, c, 0, 0.16); box(g, -0.2, 1.05, 0, 2.2, 0.7, 1.6, "#1b2a34", 0, 0.18); box(g, 2, 0.6, 0, 0.06, 0.22, 1.5, "#fff0c4", 2); box(g, -2, 0.6, 0, 0.06, 0.2, 1.5, "#ff3b2e", 1.4); bake(g, false); g.position.y = -0.45; return g; });
  const MAXF = 64, fig = makeFigures(scene, MAXF), fx = effects(scene, calm), plots = {}, walkers = []; let bulbs = null, dirty = true, t = 0;
  for (let i = 0; i < MAXF; i++) fig.hide(i);
  const any = (a) => a[Math.floor(Math.random() * a.length)];
  const customer = () => ({ pants: any(["#22313c", "#3d5872", "#5b4636"]), shirt: any(["#f2502e", "#ffb23e", "#63d8b4", "#3b7fd0", "#f4efe6", "#ff7fa5", "#7a5cc0", "#a3c644"]), skin: any(["#f3c9a0", "#d79a6c", "#9b623e", "#6b4129"]), hair: any(["#1d1715", "#4b2c1c", "#c98b3a", "#e0527a", "#2f5fa8"]), item: "#ffe8c4" });
  function empty(seat) { const p = SEAT[seat], g = grp(scene, p.x, p.z); box(g, 0, -0.38, 0, 24, 0.4, 24, "#33464f"); for (let i = 0; i < 8; i++) box(g, -9 + (i % 4) * 6, 0.02, -7 + Math.floor(i / 4) * 12, 2.4, 0.02, 1.6, "#3b4f59"); box(g, 0, 0, 6, 0.2, 2.4, 0.2, C.wood); box(g, 0, 1.6, 6.1, 4.4, 1.7, 0.16, "#fff3dc"); box(g, 0, 2.55, 6.2, 3.2, 0.24, 0.04, C.tom); box(g, 0, 2.05, 6.2, 2.4, 0.18, 0.04, "#8fa3ad"); bake(g, false); return g; }
  function plot(p) { // one lot; add() brings in whatever stalls have been opened since last time
    const at = SEAT[p.seat], g = grp(scene, at.x, at.z, 0, DECK[p.place]), L = [], o = { id: p.id, seat: p.seat, place: p.place, dress: p.skin + p.hd, g, L, stalls: [], pops: [], y: DECK[p.place] };
    reseed(p.seat + 3); const d = grp(g); deck(d, p.place, L); bake(d, false); g.updateMatrixWorld(true); const all = L.splice(0); all.forEach((b) => L.push([b[0] + at.x, b[1] + o.y, b[2] + at.z, b[3], b[4]]));
    add(o, p, false); return o;
  }
  function add(o, p, pop) {
    wear(look(p.skin, false)); // neighbours are drawn without HD, there can be eight of them
    for (const i of ON) if (p.lv[i] && !o.stalls[i]) { const q = (o.stalls[i] = stall(o.g, i, PLACES[p.place].stalls[i])); o.L.push(...q.userData.bulbs); if (pop) o.pops.push({ g: q, t: 0, i }); dirty = true; }
    if (p.lv[1] && !o.belt) { o.belt = conveyor(o.g, STOCK[PLACES[p.place].stalls[0]].item); dirty = true; } wear(null);
    if (p.lv[2] && !o.lights) { o.lights = festoon(o.g, ""); const w = o.g.position; o.lights.userData.bulbs.forEach((b, k) => { if (k % 2) o.L.push([b[0] + w.x, b[1] + w.y, b[2] + w.z, b[3], b[4]]); }); dirty = true; }
  }
  const drop = (o) => { dispose(o.g); dirty = true; };
  const walker = (o, k, dress) => { let w = walkers.find((x) => !x.on); if (!w) { if (walkers.length >= MAXF - 10) return; w = { i: walkers.length + 10 }; walkers.push(w); } Object.assign(w, { on: true, o, x: Math.random() * 14 - 4, z: 7 + Math.random() * 3, ry: 0, tx: 0, tz: 8, wait: Math.random() * 3, ph: 0, k, sp: 1.6 + Math.random() }); fig.dress(w.i, dress || customer()); };
  function api(players) {
    const seen = {};
    for (const p of players) {
      seen[p.seat] = 1; let o = plots[p.seat]; const was = o && o.lv;
      if (!o || o.id !== p.id || o.place !== p.place || o.dress !== p.skin + p.hd || ON.some((i) => o.stalls[i] && !p.lv[i])) { if (o) { drop(o); walkers.forEach((w) => { if (w.o === o) { w.on = false; fig.hide(w.i); } }); } o = plots[p.seat] = plot(p); if (was) fx.burst(SEAT[p.seat].x, 6, SEAT[p.seat].z, 30, undefined, 1.4); }
      else { add(o, p, true); ON.forEach((i) => { if (was && was[i] && p.lv[i] > was[i]) { o.stalls[i].userData.hit = 0.25; const s = SPOTS[i]; fx.burst(o.g.position.x + s.x, o.y + s.top, o.g.position.z + s.z, 4); } }); }
      o.lv = p.lv.slice(); o.on = p.on;
      const want = Math.min(6, 1 + p.lv.filter(Boolean).length), mine = walkers.filter((w) => w.on && w.o === o); const boss = mine.find((w) => w.k === "boss");
      if (p.on && !boss) walker(o, "boss", { pants: "#22313c", shirt: "#ffb23e", skin: "#d79a6c", hair: "#f4efe6", item: "#fff", ...skinOf(p.skin).crew }); if (!p.on && boss) { boss.on = false; fig.hide(boss.i); } for (let i = mine.filter((w) => w.k === "c").length; i < want; i++) walker(o, "c");
    }
    for (const k of ON.concat(5, 6, 7)) if (!seen[k] && (!plots[k] || plots[k].id)) { if (plots[k]) { const o = plots[k]; drop(o); walkers.forEach((w) => { if (w.o === o) { w.on = false; fig.hide(w.i); } }); } plots[k] = { g: empty(k), stalls: [], pops: [], L: [], y: 0 }; dirty = true; }
  }
  const bounce = (u) => (u >= 1 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(u * 13)), A = new T.Vector3();
  const path = (a, b, u, out) => { // out to the street, along it, and in
    const p = SEAT[a], q = SEAT[b], sx = p.x + 12.8 * (q.x >= p.x ? 1 : -1), sz = p.z + 13, ex = q.x - 12.8 * (q.x >= p.x ? 1 : -1), ez = q.z + 13, pts = [[p.x, p.z + 9], [p.x, sz], [sx, sz], [sx, ez], [ex, ez], [q.x, ez], [q.x, q.z + 8.6]], len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const d = u * len[len.length - 1]; let i = 1; while (i < pts.length - 1 && len[i] < d) i++; const f = Math.max(0, Math.min(1, (d - len[i - 1]) / (len[i] - len[i - 1] || 1)));
    const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f, y0 = plots[a] ? plots[a].y : 0, y1 = plots[b] ? plots[b].y : 0; return out.set(x, i === 1 ? y0 : i === pts.length - 1 ? y1 : -0.36, z);
  };
  const B2 = new T.Vector3(), agents = {};
  return {
    scene, fx, plots, ring: glowRing, set: api, agents, info: () => ({ walkers: walkers.length, stalls: Object.values(plots).reduce((a, o) => a + o.stalls.filter(Boolean).length, 0) }),
    step(dt, now, missions, seatOf, px, pick, party) {
      t += dt; if (dirty) { dirty = false; if (bulbs) { scene.remove(bulbs); bulbs.geometry.dispose(); bulbs.material.dispose(); } bulbs = halos(scene, L0.concat(...Object.values(plots).map((o) => o.L))); } bulbs.material.uniforms.px.value = px; bulbs.material.uniforms.t.value = calm() ? 0 : t;
      for (const o of Object.values(plots)) {
        o.pops = o.pops.filter((p) => { p.t += dt; if (p.t > 0.25 && !p.b) { p.b = 1; const s = SPOTS[p.i]; fx.burst(o.g.position.x + s.x, o.y + 3, o.g.position.z + s.z, 24, [C.tom, C.sod, C.mint, C.cream], 1.2); } p.g.scale.setScalar(calm() ? 1 : Math.max(0.001, bounce(p.t))); return p.t < 1.2; });
        o.stalls.forEach((g) => { if (g && g.userData.hit > 0) { g.userData.hit -= dt; const k = Math.max(0, g.userData.hit) * 0.4; g.scale.set(1 + k, 1 - k, 1 + k); } }); if (o.belt) o.belt.userData.bowls.forEach((b, i) => { b.position.x = -1.7 + ((calm() ? i : t * 0.7 + i) % 4) * 0.86; });
        if (o.stalls[4]) o.stalls[4].userData.beams.forEach((b, i) => { b.rotation.set(-0.55 + Math.sin(t * 1.1 + i) * 0.22, 0, Math.sin(t * 0.9 + i * 1.6) * 0.5); });
      }
      for (const w of walkers) { if (!w.on) continue; const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz), go = d > 0.15 && w.wait <= 0; if (go) { const m = Math.min(d, w.sp * dt); w.x += (dx / d) * m; w.z += (dz / d) * m; w.ry = Math.atan2(dx, dz); w.ph += dt * w.sp * 4.2; } else if ((w.wait -= dt) < -0.01 && d <= 0.15) { w.wait = 1 + Math.random() * 4; w.tx = Math.random() < 0.7 ? Math.random() * 15 - 5 : 9; w.tz = w.tx > 8.5 ? Math.random() * 10 - 1 : 7.4 + Math.random() * 3; }
        const boss = w.k === "boss", dance = party || (boss && !go); fig.pose(w.i, w.o.g.position.x + w.x, w.o.y, w.o.g.position.z + w.z, dance && !go ? Math.PI / 4 : w.ry, { phase: w.ph, swing: go ? 1 : 0, hop: party ? Math.abs(Math.sin(t * 6 + w.i)) * 0.3 : go ? Math.abs(Math.sin(w.ph)) * 0.05 : 0, arms: dance && !go ? 0.5 + 0.5 * Math.sin(t * 4 + w.i) : 0, scale: boss ? 1.4 : 1 }); }
      const live = {}; missions.slice(0, 10).forEach((m, i) => { // agents sneaking down the street
        const a = seatOf(m.from), b = seatOf(m.to); if (a < 0 || b < 0) return fig.hide(i); const u = Math.max(0, Math.min(1, (now - m.t0) / (m.t1 - m.t0))); path(a, b, u, A); path(a, b, Math.min(1, u + 0.01), B2); const g = agents[m.id] || {}; live[m.id] = Object.assign(g, { x: A.x, y: A.y, z: A.z, m }); if (g.slot !== i) { g.slot = i; fig.dress(i, { burglar: { pants: "#14181c", shirt: "#f4efe6", hair: "#14181c", skin: "#d79a6c", item: "#ffcf4a" }, saboteur: { pants: "#3a2418", shirt: "#f2502e", hair: "#ffb23e", skin: "#9b623e", item: C.tom }, spy: { pants: "#2b3038", shirt: "#4b6170", hair: "#2b3038", skin: "#f3c9a0", item: "#8fa3ad" } }[m.kind]); }
        fig.pose(i, A.x, A.y, A.z, Math.atan2(B2.x - A.x, B2.z - A.z), { phase: t * 12, swing: 1.2, hop: Math.abs(Math.sin(t * 12)) * 0.1, item: true, scale: 1.5, lean: 0.1 }); });
      for (let i = Math.min(10, missions.length); i < 10; i++) fig.hide(i); for (const k in agents) if (!live[k]) delete agents[k]; Object.assign(agents, live); fig.flush(); fx.update(dt, t);
      cars.forEach((c, i) => { const u = ((t * 7 + i * 41) % 170) - 85, s = i % 2 ? 0.5 : -0.5; if (i < 2) { c.position.x = u; c.position.z = s * GAP + 2.2; c.rotation.y = 0; } else { c.position.x = s * GAP + 2.2; c.position.z = -u; c.rotation.y = Math.PI / 2; } });
      glowRing.visible = pick >= 0; if (pick >= 0) { glowRing.position.x = SEAT[pick].x; glowRing.position.z = SEAT[pick].z; glowRing.material.opacity = 0.6 + Math.sin(t * 4) * 0.3; }
    },
  };
}
