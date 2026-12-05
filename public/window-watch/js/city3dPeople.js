// People inside the rooms of the analytic city.
//
// They are placed by the mission rule (jacket colour etc.) into lit windows that face the
// player, chosen from the city's own geometry, so their u,v on the sphere is exact. The
// shader draws them; a hit is decided by GPU picking the very same shader for one pixel;
// the knockdown is a small patch of the sphere re-traced every frame while they fall.
import * as THREE from 'three';
import { cellAt, windowLit, EYE, WIN, MAXP, h3 } from './city3d.js';
import { D2R, RADIUS } from './world.js';
import { mulberry32 } from './cityGen.js';

const JACKET = { red: [0.62, 0.04, 0.05], green: [0.07, 0.25, 0.1], navy: [0.05, 0.08, 0.2], grey: [0.25, 0.25, 0.26], black: [0.03, 0.03, 0.035], mustard: [0.5, 0.35, 0.06], brown: [0.22, 0.12, 0.06], teal: [0.04, 0.25, 0.25], white: [0.6, 0.6, 0.6], purple: [0.2, 0.08, 0.28] };
const SKIN = [[0.78, 0.55, 0.42], [0.62, 0.4, 0.28], [0.42, 0.26, 0.16], [0.28, 0.17, 0.1], [0.72, 0.5, 0.38]];
const HAIR = [[0.05, 0.03, 0.02], [0.18, 0.1, 0.05], [0.4, 0.26, 0.12], [0.55, 0.5, 0.45], [0.35, 0.12, 0.05]];

const toLonLat = (v) => { const d = v.clone().sub(EYE).normalize(); return { lon: ((Math.atan2(d.z, d.x) / D2R) + 360) % 360, lat: Math.asin(d.y) / D2R, dist: v.distanceTo(EYE) }; };

// Every lit, street-facing window that looks back at the player
export function candidateWindows(playerG) {
  const out = [];
  const ci = Math.floor(EYE.x / 10), ck = Math.floor(EYE.z / 10);
  const faces = [[1, 0, 0, 0], [-1, 0, 1, 0], [0, 1, 2, 1], [0, -1, 3, 1]]; // nx, nz, face code, axis (0: wall ⟂ x)
  for (let i = ci - 2; i <= ci + 30; i++) for (let k = ck - 30; k <= ck + 30; k++) {
    const c = cellAt(i, k, playerG);
    if (c.street || (c.g[0] === playerG[0] && c.g[1] === playerG[1])) continue;
    for (const [nx, nz, face, ax] of faces) {
      const nb = cellAt(i + nx, k + nz, playerG);
      if (!nb.street) continue;
      const wallX = nx > 0 ? (i + 1) * 10 : i * 10, wallZ = nz > 0 ? (k + 1) * 10 : k * 10;
      const center = ax === 0 ? new THREE.Vector3(wallX, 15, k * 10 + 5) : new THREE.Vector3(i * 10 + 5, 15, wallZ);
      const toEye = EYE.clone().sub(center).setY(0).normalize();
      if (toEye.x * nx + toEye.z * nz < 0.2) continue;
      const a0 = ax === 0 ? k * 10 : i * 10;
      for (let col = Math.ceil(a0 / WIN.colW); (col + 1) * WIN.colW <= a0 + 10; col++) {
        for (let fl = 0; WIN.floor0 + (fl + WIN.fy1) * WIN.floorH < c.h - 1.4; fl++) {
          if (!windowLit(c.g, face, fl, col)) continue;
          const y = WIN.floor0 + fl * WIN.floorH + 1.95;
          const pos = ax === 0 ? new THREE.Vector3(wallX, y, (col + 0.5) * WIN.colW) : new THREE.Vector3((col + 0.5) * WIN.colW, y, wallZ);
          const ll = toLonLat(pos);
          if (ll.dist < 18 || ll.dist > 300) continue;
          // people need a reasonably square-on view into the room
          const v = EYE.clone().sub(pos).normalize();
          if (v.x * nx + v.z * nz < 0.42) continue;
          out.push({ pos, face, g: c.g, fl, col, n: new THREE.Vector3(nx, 0, nz), ...ll });
        }
      }
    }
  }
  return out;
}

export class City3DPeople {
  constructor(scene, mission, world) {
    this.world = world; this.scene = scene;
    const rnd = mulberry32(mission.seed ?? 77);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const cands = candidateWindows(world.playerG);
    // Visible from here? Ask the shader: the wall must be the first thing along the ray.
    // (Checked lazily, only for windows we are about to use.)
    const vis = new Map();
    const visible = (c) => {
      if (!vis.has(c)) {
        const body = c.pos.clone().addScaledVector(c.n, -0.75).add(new THREE.Vector3(0, -0.65, 0));
        const r = world.pick(body.clone().sub(EYE).normalize()), d = body.distanceTo(EYE);
        vis.set(c, r.kind === 1 && r.dist > d - 3 && r.dist < d + 0.2);
      }
      return vis.get(c);
    };
    // Targets spread over the playable arc so you have to look around; decoys anywhere.
    const nT = mission.targetCount ?? 10, nD = mission.decoyCount ?? 26;
    const shuffled = cands.map((c) => [rnd(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const used = new Set(), list = [];
    const take = (c) => { used.add(c); return c; };
    const want = mission.target;
    // Oversample: up to 3 candidates per target sector, plus decoys, then keep the ones the
    // shader confirms are visible under a dart aimed at their chest.
    for (let s = 0; s < nT; s++) {
      const lo = -88 + (176 / nT) * s, hi = lo + 176 / nT;
      for (let k = 0; k < 3; k++) {
        const c = shuffled.find((x) => !used.has(x) && ((x.lon + 180) % 360) - 180 >= lo && ((x.lon + 180) % 360) - 180 < hi && visible(x));
        if (c) list.push({ w: take(c), jacket: want.jacket, hat: rnd() < 0.25 ? 'beanie' : null, sector: s, offset: (rnd() - 0.5) * 0.3 });
      }
    }
    const build = (src) => src.map((p, i) => {
      // where their chest actually is: 0.75 m inside the room, shifted along the wall
      const ax = p.w.face < 2 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const chest = p.w.pos.clone().addScaledVector(p.w.n, -0.75).addScaledVector(ax, p.offset).add(new THREE.Vector3(0, -0.65, 0));
      return {
        src: p, def: { ...p, ...p.w, ...toLonLat(chest) }, chest,
        pos: p.w.pos, face: p.w.face, idx: i, offset: p.offset,
        jacketRgb: JACKET[p.jacket], skinRgb: pick(SKIN), hairRgb: pick(HAIR), hat: p.hat,
        isTarget: Object.entries(want).every(([k, v]) => p[k] === v),
        state: 'idle', t0: 0, patch: null,
      };
    });
    // the chest and the shoulders must both be in view, so aiming centre-mass works
    const hits = (p) => [[0, 0], [0, 0.3]].every(([, b]) => world.pick(p.chest.clone().add(new THREE.Vector3(0, b, 0)).sub(EYE).normalize()).pid === p.idx);
    const decoyJ = Object.keys(JACKET).filter((j) => j !== want.jacket);
    let di = 0, ok = [];
    // Validate in rounds: targets first, then keep topping up decoys until we have enough
    for (let round = 0; round < 4; round++) {
      const batch = [...ok];
      for (const c of shuffled) {
        if (batch.length >= MAXP) break;
        if (round === 0) break;
        if (used.has(c) || !visible(c)) continue;
        batch.push({ w: take(c), jacket: decoyJ[di % decoyJ.length], hat: di % 5 === 0 ? 'santa' : rnd() < 0.2 ? 'beanie' : null, sector: -1, offset: (rnd() - 0.5) * 0.3 });
        di++;
      }
      const all = build(round === 0 ? list : batch);
      world.setPeople(all);
      ok = all.filter(hits).map((p) => p.src);
      if (ok.filter((p) => p.sector < 0).length >= nD) break;
    }
    const final = [];
    for (let s = 0; s < nT; s++) { const t = ok.find((p) => p.sector === s); if (t) final.push(t); }
    // a sector with no visible window borrows a spare target from elsewhere
    for (const t of ok) { if (final.filter((p) => p.sector >= 0).length >= nT) break; if (t.sector >= 0 && !final.includes(t)) final.push(t); }
    final.push(...ok.filter((p) => p.sector < 0).slice(0, nD));
    console.log(`[people] candidates ${cands.length}, targets ${final.filter((p) => p.sector >= 0).length}, decoys ${final.filter((p) => p.sector < 0).length}`);
    this.list = build(final);
    world.setPeople(this.list);
    this.targetsTotal = this.list.filter((p) => p.isTarget).length;
  }

  // Lon/lat box around a window for its live patch
  windowBox(p) {
    const ax = p.face < 2 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const pts = [];
    for (const s of [-1, 1]) for (const t of [-1.4, 0.9]) pts.push(toLonLat(p.pos.clone().addScaledVector(ax, s * 0.85).add(new THREE.Vector3(0, t, 0))));
    let lons = pts.map((q) => q.lon);
    if (Math.max(...lons) - Math.min(...lons) > 180) lons = lons.map((l) => (l > 180 ? l - 360 : l));
    return { lon0: Math.min(...lons), lon1: Math.max(...lons), lat0: Math.min(...pts.map((q) => q.lat)), lat1: Math.max(...pts.map((q) => q.lat)) };
  }

  async redraw(p) {
    const b = this.windowBox(p);
    const ppd = Math.min(900, Math.max(this.world.basePPD * 3, this.world.screenPPD || 0));
    const W = Math.max(8, Math.min(768, Math.round((b.lon1 - b.lon0) * ppd))), H = Math.max(8, Math.min(768, Math.round((b.lat1 - b.lat0) * ppd)));
    await this.world.drawPatch(p.patch, b.lon0, b.lon1 - b.lon0, b.lat0, b.lat1, W, H, RADIUS * 0.985);
  }

  update(t) {
    for (const p of this.list) {
      if (p.state !== 'falling') continue;
      const k = Math.min(1, (t - p.t0) / 1.3);
      const f = k < 0.15 ? 0 : Math.pow((k - 0.15) / 0.85, 1.6);
      this.world.setFall(p.idx, f);
      this.redraw(p);
      if (k >= 1) { p.state = 'down'; this.world.invalidate(); }
    }
  }

  // dir: where the dart actually goes (after drop)
  shoot(dir) {
    const r = this.world.pick(dir);
    const p = r.pid >= 0 ? this.list[r.pid] : null;
    if (p && p.state === 'idle') return { person: p, point: dir.clone().multiplyScalar(RADIUS * 0.98), dist: r.dist };
    return null;
  }

  knockDown(p, t) {
    p.state = 'falling'; p.t0 = t;
    if (!p.patch) p.patch = this.world.makePatch(1);
  }

  reset() {
    for (const p of this.list) {
      p.state = 'idle'; this.world.setFall(p.idx, 0);
      if (p.patch) p.patch.mesh.visible = false;
    }
    this.world.invalidate();
  }
}
export { h3 };
