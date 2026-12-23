import { T, boxGeo, SHIRTS, dotTex } from "./kit.js";
import { SPOTS, STAFF } from "./stalls.js";
const SKIN = ["#f3c9a0", "#d79a6c", "#9b623e", "#6b4129", "#ffd9b8"], HAIR = ["#1d1715", "#4b2c1c", "#c98b3a", "#d9d3c8", "#e0527a", "#2f5fa8", "#f2502e", "#ffb23e", "#7a5cc0"], PANTS = ["#22313c", "#3d5872", "#5b4636", "#2b3038", "#8b8f94"];
const any = (a) => a[Math.floor(Math.random() * a.length)];
// part: geometry, offset from the feet, colour slot
const PARTS = [
  [boxGeo(0.25, 0.62, 0.28, 0), "pants"], [boxGeo(0.25, 0.62, 0.28, 0), "pants"], [boxGeo(0.66, 0.7, 0.36, 0.1), "shirt"],
  [boxGeo(0.19, 0.6, 0.24, 0.07), "shirt"], [boxGeo(0.19, 0.6, 0.24, 0.07), "shirt"], [boxGeo(0.54, 0.5, 0.5, 0.12), "skin"], [boxGeo(0.61, 0.24, 0.59, 0.08), "hair"], [boxGeo(0.34, 0.1, 0.03, 0), "eyes"], [boxGeo(0.26, 0.24, 0.26, 0.05), "item"],
];
const M = new T.Matrix4(), L = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), S = new T.Vector3(1, 1, 1), HIDE = new T.Matrix4().makeScale(0, 0, 0), K = new T.Color();
export function makeFigures(scene, max, hd) { // blocky people drawn as instances: 9 draw calls however big the crowd
  const mat = hd || new T.MeshLambertMaterial(), parts = PARTS.map(([g]) => { const m = new T.InstancedMesh(g, mat, max); m.frustumCulled = false; m.userData.shared = true; scene.add(m); return m; });
  const sh = new T.InstancedMesh(new T.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: dotTex(), color: "#000", transparent: true, opacity: 0.55, depthWrite: false }), max); sh.frustumCulled = false; scene.add(sh);
  const set = (i, k, x, y, z, rx) => { L.makeRotationX(rx); L.setPosition(x, y, z); parts[k].setMatrixAt(i, L.premultiply(M)); };
  return {
    parts, dress(i, o) { PARTS.forEach(([, slot], k) => parts[k].setColorAt(i, K.set(slot === "eyes" ? "#17120f" : o[slot] || "#fff"))); parts.forEach((m) => { if (m.instanceColor) m.instanceColor.needsUpdate = true; }); },
    hide(i) { parts.forEach((m) => m.setMatrixAt(i, HIDE)); sh.setMatrixAt(i, HIDE); },
    pose(i, x, y, z, ry, o = {}) { // o: walk phase, swing, hop, dance, item, scale
      const sw = Math.sin(o.phase || 0) * (o.swing || 0), hop = o.hop || 0, sc = o.scale || 1;
      E.set(0, ry, o.lean || 0); Q.setFromEuler(E); S.setScalar(sc); M.compose(V.set(x, y + hop, z), Q, S);
      set(i, 0, -0.15, 0.34 + Math.max(0, sw) * 0.12, sw * 0.24, -sw * 0.7); set(i, 1, 0.15, 0.34 + Math.max(0, -sw) * 0.12, -sw * 0.24, sw * 0.7);
      set(i, 2, 0, 0.95, 0, 0); const up = o.arms || 0;
      set(i, 3, -0.43, 0.98 + up * 0.5, sw * -0.14 + up * 0.1, up ? -2.6 * up : sw * 0.6);
      if (o.item) { set(i, 4, 0.43, 1.02, 0.22, -1.15); set(i, 8, 0.38, 1.12, 0.52, 0); } else { set(i, 4, 0.43, 0.98 + up * 0.5, sw * 0.14 + up * 0.1, up ? -2.6 * up : -sw * 0.6); parts[8].setMatrixAt(i, HIDE); }
      set(i, 5, 0, 1.56, 0, 0); set(i, 6, 0, 1.79, -0.02, 0); set(i, 7, 0, 1.58, 0.25, 0);
      L.makeTranslation(x, y + 0.05, z); sh.setMatrixAt(i, L);
    },
    flush() { parts.forEach((m) => { m.instanceMatrix.needsUpdate = true; }); sh.instanceMatrix.needsUpdate = true; },
    remove() { [...parts, sh].forEach((m) => { scene.remove(m); m.dispose(); }); },
  };
}
const queue = [
  (n) => [5.5 + n * 0.72, 6.1 + n * 0.72, Math.PI * 1.25], null,
  (n) => [3.6 + (n % 5) * 1.05, -2.7 + Math.floor(n / 5) * 1.1, Math.PI], (n) => [-5.3 + Math.floor(n / 5) * 1.1, -4.8 + (n % 5) * 1.1, -Math.PI / 2],
  (n) => [-4.9 + (n % 6) * 1.25 + (Math.floor(n / 6) % 2) * 0.5, -4.6 + Math.floor(n / 6) * 1.15, Math.PI],
];
const QMAX = [7, 0, 8, 8, 18];
export function crowd(scene, max, hooks) {
  const fig = makeFigures(scene, max + 6), P = [], used = STAFFED();
  function STAFFED() { return QMAX.map((n) => new Array(n).fill(false)); }
  for (let i = 0; i < max; i++) { P.push({ i, on: false }); fig.hide(i); }
  const staff = [0, 1, 2, 3, 4].map((k) => ({ i: max + k, k }));
  const looks = () => ({ pants: any(PANTS), shirt: any(SHIRTS), skin: any(SKIN), hair: any(HAIR), item: any(["#f2502e", "#ffe8c4", "#63d8b4", "#ffb23e"]) });
  const uniform = (crew) => staff.forEach((s) => { s.look = s.look || looks(); fig.dress(s.i, { ...s.look, shirt: ["#22313c", "#e9e2d6", "#7a5cc0", "#2f8f86", "#ffb23e"][s.k], hair: "#f4efe6", ...crew }); });
  staff.forEach((s) => fig.hide(s.i)); uniform();
  let wait = 0, vip = null;
  const api = {
    P, fig, spawn: [[-13, 12.9]], menu: ["noodle", "kitchen", "thrift", "arcade", "stage"], uniform, lv: [1, 0, 0, 0, 0], love: [1, 1, 1, 1, 1], target: 6, get vip() { return vip; },
    clear() { P.forEach((p) => { p.on = false; fig.hide(p.i); }); used.forEach((u) => u.fill(false)); vip = null; },
    enter(gold) {
      const p = P.find((q) => !q.on); if (!p) return null; const s = any(api.spawn);
      Object.assign(p, { on: true, x: s[0], z: s[1], ry: 0, sp: 1.9 + Math.random() * 1.1, ph: Math.random() * 6, st: "walk", slot: null, t: 0, bought: false, gold: !!gold, scale: gold ? 1.35 : 0.92 + Math.random() * 0.16, age: 0 });
      fig.dress(p.i, gold ? { pants: "#b87410", shirt: "#ffcf4a", skin: "#f3c9a0", hair: "#ffb23e", item: "#ffcf4a" } : looks());
      if (gold) { vip = p; p.st = "tour"; p.t = 22; p.tx = 0; p.tz = 7; } else aim(p); return p;
    },
    update(dt, time) {
      const n = P.reduce((a, p) => a + (p.on && !p.gold), 0); wait -= dt; if (n < api.target && wait < 0) { api.enter(); wait = 0.25 + Math.random() * 0.6; }
      for (const p of P) if (p.on) step(p, dt, time);
      staff.forEach((s) => { // someone behind every counter
        const post = STAFF[api.menu[s.k]]; if (!api.lv[s.k] || !post) return fig.hide(s.i); const a = SPOTS[s.k], [lx, back, up] = post, c = Math.cos(a.ry), n2 = Math.sin(a.ry);
        fig.pose(s.i, a.x + lx * c + back * n2, up, a.z - lx * n2 + back * c, a.ry, { phase: time * 7, swing: 0.35, hop: Math.abs(Math.sin(time * (s.k === 4 ? 7 : 4))) * 0.07, arms: s.k === 4 && Math.sin(time * 1.7) > 0.5 ? 0.8 : 0 });
      });
      fig.flush();
    },
    done(p) { if (p === vip) vip = null; leave(p); },
  };
  function aim(p) {
    const w = api.lv.map((l, i) => (l && QMAX[i] && used[i].includes(false) ? [1.4, 0, 1, 1.1, 1.8][i] * Math.max(0.02, api.love[i]) : 0)), sum = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum, i = w.findIndex((v) => (r -= v) < 0);
    if (!sum || i < 0 || Math.random() < 0.12) { p.st = "tour"; p.t = 5 + Math.random() * 8; p.tx = Math.random() * 15 - 7; p.tz = 6 + Math.random() * 3; return; }
    const k = used[i].indexOf(false); used[i][k] = true; p.slot = [i, k]; [p.tx, p.tz, p.face] = queue[i](k); p.st = "walk";
  }
  function free(p) { if (p.slot) { used[p.slot[0]][p.slot[1]] = false; p.slot = null; } }
  function leave(p) { free(p); const s = any(api.spawn); p.st = "leave"; p.tx = s[0]; p.tz = s[1]; }
  function step(p, dt, time) {
    p.age += dt; const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); let walking = false;
    if (d > 0.12 && p.st !== "buy") {
      walking = true; let vx = dx / d, vz = dz / d;
      for (let i = 0; i < 5; i++) { // steer around stalls
        if (!api.lv[i]) continue; const s = SPOTS[i], ox = p.x - s.x, oz = p.z - s.z, o = Math.hypot(ox, oz) || 1, room = s.r + 0.5;
        if (o < room && Math.hypot(p.tx - p.x, p.tz - p.z) > 1) { const f = (room - o) * 2.2; const side = ox * vz - oz * vx > 0 ? 1 : -1; vx += (ox / o) * f + (oz / o) * side * 0.9; vz += (oz / o) * f - (ox / o) * side * 0.9; }
      }
      const q = Math.hypot(vx, vz) || 1, mv = Math.min(d, p.sp * dt); p.x += (vx / q) * mv; p.z += (vz / q) * mv;
      let t = Math.atan2(vx, vz) - p.ry; t = Math.atan2(Math.sin(t), Math.cos(t)); p.ry += t * Math.min(1, dt * 9); p.ph += dt * p.sp * 4.2;
    } else if (p.st === "walk") { p.st = "buy"; p.t = 3 + Math.random() * 5; }
    else if (p.st === "leave") { p.on = false; if (p === vip) vip = null; return fig.hide(p.i); }
    if (p.st === "buy") {
      let t = p.face - p.ry; t = Math.atan2(Math.sin(t), Math.cos(t)); p.ry += t * Math.min(1, dt * 6); p.t -= dt;
      if (p.t < 0) { const i = p.slot[0]; if (Math.random() < api.love[i] * 0.9 + 0.1) { p.bought = i !== 4; hooks.sold(i, p); } if (i !== 4 || Math.random() < 0.3) { free(p); if (Math.random() < 0.45) aim(p); else leave(p); } else p.t = 5; }
    }
    if (p.st === "tour") { p.t -= dt; if (d < 0.3) { p.tx = Math.random() * 14 - 6; p.tz = 6 + Math.random() * 3.2; } if (p.t < 0) leave(p); }
    if (p.age > 90 && p.st !== "leave") leave(p); if (p.age > 130) { free(p); p.on = false; if (p === vip) vip = null; return fig.hide(p.i); }
    const dance = p.st === "buy" && p.slot && p.slot[0] === 4;
    fig.pose(p.i, p.x, 0, p.z, p.ry, { phase: p.ph, swing: walking ? 1 : 0, hop: dance ? Math.abs(Math.sin(time * 6 + p.i)) * 0.22 : walking ? Math.abs(Math.sin(p.ph)) * 0.05 : 0, arms: dance ? 0.5 + 0.5 * Math.sin(time * 3 + p.i) : p.gold ? Math.max(0, Math.sin(time * 5)) : 0, lean: dance ? Math.sin(time * 6 + p.i) * 0.09 : 0, item: p.bought && !dance, scale: p.scale });
  }
  return api;
}
