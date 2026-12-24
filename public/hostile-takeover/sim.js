// Hostile Takeover: battle engine. No rendering here, so it also runs in Node for balance tests.
// Every fighter is 8 Verlet particles held together by distance constraints. Living fighters are
// "driven": soft springs pull the particles toward a standing, walking or swinging pose. Weaken
// the springs (u.mus) and they stagger; cut them and they are a ragdoll.
(function (root) {
  const DT = 1 / 60, G = 13 * DT * DT;
  const HEAD = 0, CHEST = 1, HIP = 2, HL = 3, HR = 4, FL = 5, FR = 6, TIP = 7, N = 8;
  const RAD = [.24, .22, .2, .07, .07, .06, .06, .06];
  const { byId, MAPS } = root.DATA;
  const LEG = .84, TORSO = .5, NECK = .42, ARM = .74;
  // Versus mode runs the same battle separately on two phones, so it has to come out bit for bit the same.
  // Browsers disagree in the last digits of Math.sin and friends; + - * / and sqrt are exact everywhere. Use only these here.
  const PI = 3.141592653589793, TAU = 2 * PI;
  function sin(x) { x -= TAU * Math.floor(x / TAU + .5); if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x; const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156)))))); }
  const cos = x => sin(x + PI / 2);
  function atan1(t) { let o = 0; if (t > .41421356) { t = (t - 1) / (t + 1); o = PI / 4; } const q = t * t; return o + t * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q * (1 / 13 - q / 15))))))); }
  function atan2(y, x) { const a = Math.abs(y), b = Math.abs(x); if (a === 0 && b === 0) return 0; let r = a <= b ? atan1(a / b) : PI / 2 - atan1(b / a); if (x < 0) r = PI - r; return y < 0 ? -r : r; }
  const hypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  class Sim {
    constructor(mapId, seed = 1, sides = 2) {
      this.sides = sides; this.deals = []; this.n = 0; // deals: corporate mergers, {t: step it lands on, by: seat, who: unit id}
      this.mapId = mapId; this.map = MAPS[mapId]; this.units = []; this.shots = []; this.zones = []; this.drones = []; this.props = [];
      this.t = 0; this.seed = seed; this.uid = 1; this.running = false; this.over = null; this.win = null; this.events = [];
      for (const [k, x, z] of this.map.props) this.addProp(k, x, z);
    }
    rnd() { let t = this.seed += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    // rec is an optional Recorder (report.js). It only ever reads, so a recorded battle plays out exactly like an unrecorded one.
    emit(type, a, b, c) { if (this.rec) this.rec.event(type, a, b, c); if (this.events.length < 400) this.events.push([type, a, b, c]); }
    addProp(k, x, z, y = .4) {
      const r = { swivel: .42, plant: .35, bin: .26, carton: .32, gift: .3, chair: .42 }[k];
      const p = { k, r, x: [x, y, z], p: [x, y, z], o: [x, y, z], q: [0, 0, 0, 1], w: [0, 0, 0], yaw: this.rnd() * 6.28 };
      this.props.push(p); return p;
    }

    add(id, team, x, z) {
      const T = byId[id], s = T.scale, u = {
        id: this.uid++, T, team, s, hp: T.hp, max: T.hp, alive: true, mus: 1, down: 0, yaw: this.sides < 3 && team < 2 ? (team ? 0 : Math.PI) : z > 0 ? Math.PI : 0, f: [0, 0, team ? 1 : -1],
        x: new Float64Array(24), p: new Float64Array(24), o: new Float64Array(24), W: [1.2, .6, .5, 2.2, 2.2, 1.4, 1.4, 2.4],
        phase: this.rnd() * 6.28, seedf: this.rnd() * 100, tgt: null, think: this.rnd() * .3, cd: this.rnd() * .5, perk: (T.perkCd || 0) * (.25 + this.rnd() * .3),
        atk: 0, atkT: 0, hitset: null, burst: T.burst || 0, slow: 0, freeze: 0, sleep: 0, stun: 0, mark: 0, buff: 0, bugs: 0, slip: 0, charge: 0, fireT: 0, still: 0, asleep: false,
        kills: 0, dealt: 0, forks: 0, way: null, ctrl: null, skin: Math.floor(this.rnd() * 6), born: this.t, home: [x, z], speedNow: 0,
      };
      if (T.perk === 'gambler') u.r = { tackleT: 2.5, betT: 3.5, hot: 0 };
      if (T.perk === 'tycoon') u.j = { hireT: 3, campT: 5, canoeT: 2, hired: 0 };
      if (T.perk === 'farmer') u.k = { botT: 1.5, dustT: 7, tractorT: 3, pushT: 9, built: 0, pow: 1 };
      this.pose(u, x, z); this.units.push(u);
      if (T.perk === 'gadgets') u.g = { log: {}, patch: null, patchT: 5, wallT: 4, jetT: 6, waveT: 2, drones: false, undone: false, shots: 0 };
      return u;
    }
    pose(u, x, z) {
      const s = u.s, a = u.yaw, fx = sin(a), fz = cos(a), rx = -fz, rz = fx, y0 = 0, L = u.T.L;
      const set = (i, r, y, f) => { const k = i * 3; u.x[k] = x + (rx * r + fx * f) * s; u.x[k + 1] = y0 + y * s; u.x[k + 2] = z + (rz * r + fz * f) * s; };
      set(HIP, 0, LEG * .97, 0); set(CHEST, 0, LEG * .97 + TORSO, 0); set(HEAD, 0, LEG * .97 + TORSO + NECK, 0.02);
      set(HL, -.3, 1.05, .32); set(HR, .3, 1.05, .32); set(FL, -.13, .06, .05); set(FR, .13, .06, -.05);
      set(TIP, .3, 1.05 + L * .8 / s, .32 + L * .55 / s);
      u.p.set(u.x); u.o.set(u.x); u.f = [fx, 0, fz];
    }

    // ---- world queries
    floorAt(x, z) { const m = this.map; return (!m.walls && (Math.abs(x) > m.w / 2 || Math.abs(z) > m.d / 2)) ? -1e3 : 0; }
    groundAt(x, y, z) {
      let g = this.floorAt(x, z);
      for (const b of this.map.boxes) if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && y > b.h - .1 && b.h > g) g = b.h;
      return g;
    }
    blocker(ax, az, bx, bz, pad) {
      let best = null, bt = 2;
      for (const b of this.map.boxes) {
        const t = segBox(ax, az, bx, bz, b, pad); if (t !== null && t < bt) { bt = t; best = b; }
      }
      return best;
    }
    foes(u) { const t = u.team; return this.units.filter(v => v.alive && v.team !== t); }
    dist(u, v) { const a = u.x, b = v.x; return hypot(a[6] - b[6], a[8] - b[8]); }

    // ---- effects on a fighter
    push(u, vx, vy, vz, part = CHEST, k = 1) {
      const m = k / u.T.mass, p = u.p; u.asleep = false; u.still = 0;
      for (let i = 0; i < N; i++) { const f = (i === part ? 1.25 : .7) * m * DT, j = i * 3; p[j] -= vx * f; p[j + 1] -= vy * f; p[j + 2] -= vz * f; }
      const mag = hypot(vx, vy, vz) * m;
      u.mus = Math.min(u.mus, clamp(1.05 - mag * .11, .1, 1));
      if (mag > 7.5 && u.alive) u.down = Math.max(u.down, .5 + mag * .06);
    }
    hurt(v, amt, src, how) {
      if (!v.alive || this.over) return;
      if (v.mark > 0) amt *= 1.6;
      if (v.g) { const id = src ? src.T.id : ''; v.g.log[id] = (v.g.log[id] || 0) + amt; if (v.g.patch === id) amt *= .42; if (v.shield > 0) amt *= .5; if (!v.g.undone && v.hp - amt < v.max * .3) { this.undo(v); return; } }
      const real = Math.min(amt, v.hp); if (this.rec) this.rec.hurt(v, real, src); v.hp -= amt; if (src) src.dealt += real;
      if (v.sleep > 0) { v.sleep = 0; }
      if (v.hp <= 0) this.ko(v, src, how); 
    }
    ko(v, src, how) {
      v.alive = false; v.mus = 0; v.hp = 0; v.atk = 0;
      if (src && src !== v) src.kills++;
      this.emit('ko', v, src, how);
      if (v.k) for (const b of this.units) if (b.alive && b.maker === v) this.ko(b, null, 'off'); // no farmer, no robots
    }
    boom(x, y, z, r, dmg, knock, team, src) {
      this.emit('boom', [x, y, z], r);
      for (const v of this.units) {
        if (v.team === team) continue;
        const dx = v.x[3] - x, dy = v.x[4] - y, dz = v.x[5] - z, d = hypot(dx, dy, dz);
        if (d > r + .3) continue;
        const f = 1 - .55 * d / (r + .3), h = hypot(dx, dz) || 1;
        this.push(v, dx / h * knock * f, knock * .75 * f, dz / h * knock * f);
        if (v.alive) this.hurt(v, dmg * f, src);
      }
      for (const p of this.props) { const dx = p.x[0] - x, dz = p.x[2] - z, d = hypot(dx, dz); if (d < r + .6) { const k = knock * .8 * DT / (d || 1); p.p[0] -= dx * k; p.p[1] -= knock * .7 * DT; p.p[2] -= dz * k; p.w = [this.rnd() * 12 - 6, this.rnd() * 6 - 3, this.rnd() * 12 - 6]; } }
    }
    applyFx(fx, v, src) {
      if (!v.alive) return;
      const big = v.T.mass > 3 ? .45 : 1; // the CEO shrugs off office politics faster
      if (fx === 'slow') { v.slow = 2.6 * big; this.emit('fx', v, 'tape'); }
      else if (fx === 'mark') { v.mark = 6; this.emit('fx', v, 'mark'); }
      else if (fx === 'freeze') { v.freeze = 2 * big; v.atk = 0; this.emit('fx', v, 'freeze'); }
      else if (fx === 'fire') { if (!v.fireT) { v.fireT = 1.0; v.fireBy = src; this.emit('fx', v, 'slip'); } }
      else if (fx === 'pull') {
        const dx = src.x[3] - v.x[3], dz = src.x[5] - v.x[5], d = hypot(dx, dz) || 1, k = clamp(d * 1.5, 3, 11) * big;
        this.push(v, dx / d * k, 2.6, dz / d * k, CHEST, Math.min(1.2, v.T.mass)); v.stun = .7; this.emit('fx', v, 'pull');
      }
    }

    // ---- main step
    start() { this.running = true; this.t = 0; this.n = 0; for (const u of this.units) u.born = 0; }
    step() {
      const { units } = this; if (this.running) { this.t += DT; if (!this.over) for (const d of this.deals) if (d.t === this.n) this.merger(d); this.n++; }
      for (const u of units) { u.o.set(u.x); if (u.asleep) continue; if (u.alive) { if (this.running) this.brain(u); this.drive(u); } }
      for (const u of units) if (!u.asleep) this.integrate(u);
      this.collideUnits();
      for (let it = 0; it < 4; it++) for (const u of units) if (!u.asleep) { this.solve(u); if (it & 1) this.collideWorld(u); }
      for (const u of units) if (!u.asleep) { if (u.atk === 2 && u.alive) this.strikeContact(u); this.after(u); }
      this.stepShots(); if (this.drones.length) this.stepDrones(); this.stepProps(); this.stepZones();
      if (this.rec && this.running && !this.over) this.rec.tick();
      if (this.running && !this.over) this.judge();
    }
    judge() {
      const live = [0, 0, 0, 0, 0, 0, 0, 0], hp = live.slice(); let tgt = false, left = 0, top = 0;
      for (const u of this.units) if (u.alive) { live[u.team]++; hp[u.team] += u.hp; if (this.win && this.win.target === u.T.id && u.team) tgt = true; }
      const w = this.win; let r = null; for (let t = 0; t < this.sides; t++) { if (live[t]) { left++; r = t; } if (hp[t] > hp[top]) top = t; }
      if (!left) r = 'draw'; else if (left > 1) r = null; // the last company standing wins, whatever the merger is still up to
      if (r !== null || !left) { } else if (w && w.survive && this.t >= w.survive) r = 0;
      else if (w && w.target && !tgt) r = 0;
      else if (this.t > 150) { r = top; this.timeout = true; }
      // over.sum is a fingerprint of the final pose: two phones that disagree on it have drifted apart
      if (r !== null) { let sum = 0; for (const u of this.units) for (let i = 0; i < 24; i++) sum = (sum * 31 + u.x[i] * 1e3) % 1e9; this.over = { winner: r, sum }; for (const u of this.units) { u.atk = 0; u.ctrl = null; } this.emit('over', r); }
    }

    // ---- corporate merger: a legend drops through the ceiling and fights every company, sized to how much was hired
    merger(d) {
      const T = byId[d.who], m = this.map; let paid = 0; for (const u of this.units) if (u.team < this.sides && !u.clone) paid += u.T.cost;
      const k = d.who === 'craig' ? clamp(paid / 9000, .3, 1.1) : d.who === 'reed' ? clamp(paid / 6400, .4, 1.3) : clamp(paid / 5000, .5, 1.6); let best = [0, 0], bq = -1;
      for (const [x, z] of [[0, 0], [3.4, 0], [-3.4, 0], [0, 3.6], [0, -3.6], [3, 5.5], [-3, -5.5]]) {
        if (m.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + .9 && Math.abs(z - b.z) < b.d / 2 + .9)) continue;
        let q = 9; for (const v of this.units) if (v.alive && v.team > 3) q = Math.min(q, hypot(v.x[6] - x, v.x[8] - z)); if (q > bq) { bq = q; best = [x, z]; }
      }
      const u = this.add(d.who, 4 + d.by, best[0], best[1]); u.T = { ...T, dmg: T.dmg * k }; u.hp = u.max = Math.round(T.hp * k); if (u.k) u.k.pow = k; u.arrive = 2.5; u.yaw = this.rnd() * TAU; this.pose(u, best[0], best[1]);
      for (const A of [u.x, u.p, u.o]) for (let i = 1; i < 24; i += 3) A[i] += 9;
      this.emit('merger', u, d.by);
    }

    // ---- Craig. Each gadget is a small rule, and together they punish one-trick armies.
    trick(u, text, kind) { this.emit('trick', u, text, kind); }
    undo(u) {
      const g = u.g, X = u.x, [hx, hz] = u.home; g.undone = true; this.emit('poof', [X[3], X[4], X[5]]);
      const dx = hx - X[6], dz = hz - X[8]; for (const A of [X, u.p, u.o]) for (let i = 0; i < 24; i += 3) { A[i] += dx; A[i + 2] += dz; }
      u.hp = u.max * .5; u.down = u.stun = u.sleep = u.freeze = u.slow = u.mark = u.bugs = u.fly = 0; u.mus = 1; u.shield = 2; g.patchT = 1.5; g.jetT = 4;
      this.trick(u, 'pressed Ctrl+Z. The last hits never happened.', 'undo'); this.emit('poof', [hx, 1.6, hz]);
    }
    gadgets(u, tg) {
      const g = u.g, X = u.x; if (u.shield > 0) u.shield -= DT; for (const k of ['patchT', 'wallT', 'jetT', 'waveT']) g[k] -= DT;
      if (u.fly > 0) {
        u.fly -= DT; const v = u.flyAt; if (v && v.alive) { const dx = v.x[6] - X[6], dz = v.x[8] - X[8], d = hypot(dx, dz) || 1, k = Math.min(1, d); u.mvx = dx / d * 8 * k; u.mvz = dz / d * 8 * k; u.yaw = atan2(dx, dz); if (d < .8) u.fly = Math.min(u.fly, .1); }
        if (u.fly <= 0) { u.fly = 0; u.drop = 1; } return;
      }
      if (u.drop > 0) { u.drop -= DT; if (X[7] < LEG * u.s * 1.2 || u.drop <= 0) { u.drop = 0; this.quake(u, 3.8, 42, 7.5); } }
      if (!tg) return;
      if (g.patchT <= 0) {
        let best = null, m = 0; for (const k in g.log) if (g.log[k] > m) { m = g.log[k]; best = k; } g.log = {}; g.patchT = 7;
        if (best && best !== g.patch) { g.patch = best; this.trick(u, 'patched himself against: ' + byId[best].name, 'patch'); }
      }
      let near = 0; for (const v of this.units) if (v.alive && v.team !== u.team && this.dist(u, v) < 2.9) near++;
      let inc = 0; for (const p of this.shots) if (p.team !== u.team && Math.abs(p.x[0] - X[3]) + Math.abs(p.x[2] - X[5]) < 7) inc++;
      if (g.wallT <= 0 && inc >= 2) { u.shield = 3; g.wallT = 11; this.trick(u, 'raised a firewall. Shots bounce back.', 'wall'); }
      else if (g.waveT <= 0 && near >= 2) { g.waveT = 5; this.quake(u, 3.3, 20, 8); this.trick(u, 'needs some personal space.', 'wave'); }
      else if (g.jetT <= 0) { // straight over the front line, onto whoever is worth the most
        let v = null, m = 0; for (const e of this.units) if (e.alive && e.team !== u.team) { const w = e.T.cost * (e.T.shot ? 1.6 : 1) + this.rnd() * 60; if (w > m) { m = w; v = e; } }
        g.jetT = 10; if (v) { u.fly = 1.7; u.flyAt = v; u.atk = 0; this.trick(u, 'fired up the desk-fan jets.', 'jets'); }
      } else if (!g.drones && u.hp < u.max * .75) { g.drones = true; for (let i = 0; i < 3; i++) this.drones.push({ owner: u, a: i * TAU / 3, cd: .5 + i * .35, x: [X[0], X[1], X[2]], o: [X[0], X[1], X[2]] }); this.trick(u, 'deployed three helper drones.', 'drones'); }
    }
    // ---- Jason. Spends his way out of trouble, then goes outside.
    tycoon(u, tg, d) {
      const j = u.j, X = u.x; for (const k of ['hireT', 'campT', 'canoeT']) j[k] -= DT; if (!tg) return;
      if (j.canoeT <= 0 && d > 3 && d < 14 && !u.way) { j.canoeT = 9; u.canoe = u.charge = 1.35; u.hitset = new Set(); u.atk = 0; this.trick(u, 'took the canoe.', 'canoe'); }
      else if (j.hireT <= 0 && j.hired < 5 && d < 15) {
        const id = ['juniordev', 'compliance', 'caller', 'janitor', 'accountant'][j.hired++], a = u.yaw + (j.hired % 2 ? 1.5 : -1.5), m = this.map, x = clamp(X[6] + sin(a) * 1.4, -m.w / 2 + .6, m.w / 2 - .6), z = clamp(X[8] + cos(a) * 1.4, -m.d / 2 + .6, m.d / 2 - .6);
        const v = this.add(id, u.team, x, z); v.clone = true; v.yaw = u.yaw; this.pose(v, x, z); j.hireT = 5; this.emit('hired', v); this.trick(u, 'hired a ' + v.T.name.toLowerCase() + ' on the spot.', 'hire');
      } else if (j.campT <= 0 && this.units.some(v => v.alive && v.team === u.team && v.hp < v.max * .8 && this.dist(u, v) < 6)) { j.campT = 13; this.zones.push({ k: 'camp', x: X[6] - sin(u.yaw) * .9, z: X[8] - cos(u.yaw) * .9, r: 3.2, team: u.team, t: 7, by: u }); this.trick(u, 'set up camp. Everyone nearby recovers.', 'camp'); }
    }
    // ---- Reid. Slides in, kicks a ball that bounces between people, and bets on himself every few seconds. The odds are real.
    gambler(u, tg, d) {
      const r = u.r; r.tackleT -= DT; r.betT -= DT; if (!tg) return;
      if (r.tackleT <= 0 && d > 2 && d < 7 && !u.way) { r.tackleT = 8; u.charge = .7; u.hitset = new Set(); u.atk = 0; this.trick(u, 'went in with a slide tackle. No card.', 'tackle'); }
      else if (r.betT <= 0 && d < 14 && !u.atk) {
        r.betT = 6.5; const x = this.rnd();
        if (x < .3) { u.hp = Math.min(u.max, u.hp + u.max * .22); u.buff = 5; this.trick(u, 'put it all on black. Jackpot.', 'jackpot'); }
        else if (x < .6) { r.hot = 2; this.trick(u, 'called double or nothing. Double.', 'double'); }
        else if (x < .82) { r.hot = 0; for (const f of [-.28, 0, .28]) this.fire(u, tg, f); this.trick(u, 'bet on a hat-trick, and is taking all three at once.', 'double'); }
        else { u.down = 1.7; this.push(u, 0, 4.5, 0, CHEST, 1.6); this.trick(u, 'lost the bet, and is on the floor holding his shin.', 'bust'); }
      }
    }
    // ---- Kyler. Builds robots two at a time, sends up crop dusters, rides the tractor through the front line.
    farmer(u, tg, d) {
      const k = u.k, X = u.x; for (const t of ['botT', 'dustT', 'tractorT', 'pushT']) k[t] -= DT; if (!tg) return;
      const bots = this.units.filter(v => v.alive && v.maker === u);
      if (k.botT <= 0 && k.built < 10 && d < 16) {
        k.botT = 4.5; const m = this.map; for (const q of [-1, 1]) {
          const a = u.yaw + q * 1.3, x = clamp(X[6] + sin(a) * 1.5, -m.w / 2 + .6, m.w / 2 - .6), z = clamp(X[8] + cos(a) * 1.5, -m.d / 2 + .6, m.d / 2 - .6), v = this.add('farmbot', u.team, x, z);
          v.clone = true; v.maker = u; v.yaw = u.yaw; v.hp = v.max = Math.round(v.T.hp * k.pow); v.T = { ...v.T, dmg: v.T.dmg * k.pow }; this.pose(v, x, z); k.built++; this.emit('hired', v);
        }
        this.trick(u, k.built > 2 ? 'built two more robots.' : 'sent out the first two robots.', 'bots');
      } else if (k.tractorT <= 0 && d > 3 && d < 14 && !u.way) { k.tractorT = 11; u.tractor = u.charge = 1.5; u.hitset = new Set(); u.atk = 0; this.trick(u, 'let the tractor drive itself.', 'tractor'); }
      else if (k.dustT <= 0 && !k.dusted) { k.dusted = true; for (let i = 0; i < 2; i++) this.drones.push({ k: 'duster', T: { ...u.T, dmg: 9 * k.pow, knock: 1 }, S: { kind: 'seed', fx: 'slow' }, owner: u, a: i * PI, cd: .5 + i * .6, x: [X[0], X[1], X[2]], o: [X[0], X[1], X[2]] }); this.trick(u, 'launched the crop dusters.', 'drones'); }
      else if (k.pushT <= 0 && bots.length > 1) { k.pushT = 12; for (const v of bots) { v.buff = 5; v.hp = Math.min(v.max, v.hp + v.max * .35); } this.trick(u, 'pushed an update to every robot.', 'update'); }
    }
    quake(u, r, dmg, knock) {
      const X = u.x; this.emit('slam', [X[6], 0, X[8]], r);
      for (const v of this.foes(u)) { const dx = v.x[3] - X[3], dz = v.x[5] - X[5], q = hypot(dx, dz) || 1; if (q < r) { this.push(v, dx / q * knock, knock * .75, dz / q * knock); this.hurt(v, dmg, u); } }
    }
    stepDrones() {
      for (const d of this.drones) {
        const u = d.owner, X = u.x; d.o = d.x.slice(); d.a += DT * 1.5;
        if (!u.alive) { d.v = (d.v || 0) + 9 * DT; d.x[1] = Math.max(.15, d.x[1] - d.v * DT); continue; }
        const tx = X[0] + sin(d.a) * 2.1, ty = X[1] + .9 + sin(d.a * 3) * .2, tz = X[2] + cos(d.a) * 2.1; d.x[0] += (tx - d.x[0]) * .08; d.x[1] += (ty - d.x[1]) * .08; d.x[2] += (tz - d.x[2]) * .08;
        d.cd -= DT; if (d.cd > 0 || !this.running || this.over) continue; d.cd = 1.2;
        let t = null, m = 13; for (const v of this.units) if (v.alive && v.team !== u.team) { const q = hypot(v.x[3] - d.x[0], v.x[5] - d.x[2]); if (q < m) { m = q; t = v; } }
        if (t) { const dx = t.x[3] - d.x[0], dy = t.x[4] - d.x[1], dz = t.x[5] - d.x[2], q = hypot(dx, dy, dz) || 1; this.shots.push({ k: d.S ? d.S.kind : 'laser', S: d.S || u.T.shot, T: d.T || u.T, src: u, team: u.team, x: d.x.slice(), o: d.x.slice(), v: [dx / q * 26, dy / q * 26, dz / q * 26], g: 0, r: .12, life: 1.5, spin: 0, fuse: 0, hit: null }); this.emit('fire', u, d.S ? d.S.kind : 'laser'); }
      }
    }

    // ---- decision making
    brain(u) {
      const T = u.T, X = u.x;
      if (u.arrive > 0) { u.arrive -= DT; u.mvx = u.mvz = 0; u.atk = 0; if (X[7] < LEG * u.s * 1.25 || u.arrive <= 0) { u.arrive = 0; this.quake(u, 3.6, 24, 7); } return; }
      for (const k of ['slow', 'freeze', 'sleep', 'stun', 'mark', 'buff', 'slip', 'charge', 'canoe', 'tractor']) if (u[k] > 0) u[k] = Math.max(0, u[k] - DT);
      if (u.bugs > 0) { u.bugs -= DT; this.hurt(u, 9 * DT, u.bugBy); if (!u.alive) return; }
      if (u.fireT > 0) {
        u.fireT -= DT;
        if (u.fireT <= 0) {
          u.fireT = 0; const by = u.fireBy;
          if (u.hp < Math.max(130, u.max * .4) && u.T.mass < 3) { const a = this.rnd() * 6.28; this.emit('fired', u); this.ko(u, by); this.push(u, cos(a) * 5, 17, sin(a) * 5, HIP, u.T.mass); return; }
          this.push(u, 0, 5, 0); this.hurt(u, 45, by); if (!u.alive) return;
        }
      }
      if (u.down > 0) { u.down -= DT; u.mus = 0; u.mvx = u.mvz = 0; u.atk = 0; return; }
      if (u.freeze > 0 || u.sleep > 0 || u.stun > 0) { u.mvx = u.mvz = 0; u.atk = 0; u.mus = u.sleep > 0 ? 0 : Math.min(1, u.mus + DT); return; }
      u.mus = Math.min(1, u.mus + DT * 1.5);
      const rate = u.buff > 0 ? 1.45 : 1;
      u.cd -= DT * rate; u.perk -= DT * rate;

      u.think -= DT;
      if (u.think <= 0 || !u.tgt || (!u.tgt.alive)) { u.think = .35 + this.rnd() * .25; this.retarget(u); }
      const tg = u.tgt; let mx = 0, mz = 0, want = u.yaw, spd = T.speed;
      let d = 99, dx = 0, dz = 0;
      if (tg) { dx = tg.x[3] - X[6]; dz = tg.x[5] - X[8]; d = hypot(dx, dz) || .01; }
      if (u.g) { this.gadgets(u, tg); if (u.fly > 0) return; }
      if (u.j) this.tycoon(u, tg, d);
      if (u.r) this.gambler(u, tg, d);
      if (u.k) this.farmer(u, tg, d);
      const reach = T.range + (tg && !T.shot ? (tg.s - 1) * .25 : 0);

      if (u.ctrl) {
        mx = u.ctrl.mx; mz = u.ctrl.mz; const m = hypot(mx, mz);
        if (m > .1) want = atan2(mx, mz);
        if (u.ctrl.atk && tg && d < reach * 1.6) want = atan2(dx, dz);
        spd *= 1.25;
      } else if (tg) {
        want = atan2(dx, dz);
        const hold = T.shot ? reach * .88 : reach * .72;
        if (d > hold || (T.shot && u.blocked)) {
          let gx = dx, gz = dz; if (u.way) { gx = u.way[0] - X[6]; gz = u.way[1] - X[8]; if (hypot(gx, gz) < .35) u.way = null; }
          const m = hypot(gx, gz) || 1; mx = gx / m; mz = gz / m; if (u.way) want = atan2(gx, gz);
        }
      }
      if (u.charge > 0) { mx = sin(u.yaw); mz = cos(u.yaw); spd *= 2.7; this.chargeHits(u); }
      if (u.slow > 0) spd *= .35;
      if (u.atk && !T.shot) spd *= .55; if (T.style === 'gun' && u.cd <= .2 && d < reach) spd *= .4;
      u.mvx = mx * spd; u.mvz = mz * spd;
      let da = want - u.yaw; da = atan2(sin(da), cos(da)); u.yaw += clamp(da, -.16, .16);

      if (tg && u.perk <= 0 && T.perk && !u.g && !u.j) this.perk(u, tg, d);
      const go = u.ctrl ? u.ctrl.atk : (tg && d < reach && Math.abs(da) < .5);
      this.attack(u, tg, d, go);
    }
    retarget(u) {
      let best = null, bd = 1e9; const heal = u.T.perk === 'heal' && !u.ctrl;
      if (heal) for (const v of this.units) if (v.alive && v.team === u.team && v !== u && v.hp < v.max * .85) { const d = this.dist(u, v) + v.hp / v.max * 12; if (d < bd) { bd = d; best = v; } }
      if (!best) for (const v of this.units) if (v.alive && v.team !== u.team) {
        let d = this.dist(u, v) + (v === u.tgt ? -.6 : 0) + (v.sleep > 0 ? 1.5 : 0);
        if (u.T.shot && u.T.shot.fx === 'fire' && v.fireT) d += 6; if (u.T.shot && u.T.shot.fx === 'freeze' && v.freeze) d += 6;
        if (d < bd) { bd = d; best = v; }
      }
      u.tgt = best; u.way = null; u.blocked = false; if (!best) return;
      const ax = u.x[6], az = u.x[8], bx = best.x[6], bz = best.x[8], b = this.blocker(ax, az, bx, bz, .32);
      if (b) {
        u.blocked = b.h > 1.1; let bw = 1e9;
        const px = b.w / 2 + .5 * u.s + .1, pz = b.d / 2 + .5 * u.s + .1;
        for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const cx = b.x + sx * px, cz = b.z + sz * pz; if (Math.abs(cx) > this.map.w / 2 - .3) continue;
          const clear = segBox(ax, az, cx, cz, b, .3) === null, c2 = segBox(cx, cz, bx, bz, b, .3) === null;
          const L = hypot(cx - ax, cz - az) + hypot(bx - cx, bz - cz) + (clear ? 0 : 20) + (c2 ? 0 : 4);
          if (L < bw && hypot(cx - ax, cz - az) > .3) { bw = L; u.way = [cx, cz]; }
        }
      }
    }
    attack(u, tg, d, go) {
      const T = u.T;
      if (T.style === 'gun') {
        u.aim = !!tg && d < T.range * 1.1;
        if (go && u.cd <= 0) {
          this.fire(u, tg); u.cd = T.cd;
          if (T.burst && --u.burst <= 0) { u.burst = T.burst; u.cd = T.reload; }
        } return;
      }
      if (!u.atk) { if (go && u.cd <= 0) { u.atk = 1; u.atkT = T.style === 'poke' && T.cd < .6 ? .1 : .26; u.cd = T.cd; } return; }
      u.atkT -= DT * (u.buff > 0 ? 1.3 : 1);
      if (u.atkT > 0) return;
      if (u.atk === 1) {
        u.atk = 2; u.atkT = T.style === 'side' ? .3 : T.style === 'rope' ? .34 : .22; u.hitset = new Set();
        if (T.shot) { const n = T.volley || 1; for (let i = 0; i < n; i++) this.fire(u, tg, (i - (n - 1) / 2) * .13); }
        else { const f = 1.4 * DT, fx = sin(u.yaw), fz = cos(u.yaw); for (const i of [HEAD, CHEST]) { u.p[i * 3] -= fx * f; u.p[i * 3 + 2] -= fz * f; } this.emit('swing', u); }
      } else u.atk = 0;
    }
    fire(u, tg, fan = 0) {
      let T = u.T; const S = T.shot, X = u.x, muzzle = T.style === 'gun' ? TIP : T.style === 'kick' ? FR : HR; let x = X[muzzle * 3], y = X[muzzle * 3 + 1], z = X[muzzle * 3 + 2];
      if (T.style !== 'gun') y += .15;
      const fx = sin(u.yaw), fz = cos(u.yaw), heal = T.perk === 'heal' && tg && tg.team === u.team;
      let tx, ty, tz; const useT = tg && (!u.ctrl || (sin(u.yaw) * (tg.x[3] - x) + cos(u.yaw) * (tg.x[5] - z)) > 0);
      if (useT) {
        const vt = hypot(tg.x[3] - x, tg.x[5] - z) / S.v / DT * .8;
        tx = tg.x[3] + (tg.x[3] - tg.o[3]) * vt; ty = tg.x[4] - .08; tz = tg.x[5] + (tg.x[5] - tg.o[5]) * vt;
      } else { tx = x + fx * 9; ty = 1.1; tz = z + fz * 9; }
      let dx = tx - x, dz = tz - z; const h = hypot(dx, dz) || .1, g = 13 * (S.g ?? 1), t = h / S.v;
      const a = atan2(dx, dz) + fan + (this.rnd() - .5) * 2 * S.spread, vy = (ty - y) / t + .5 * g * t + (this.rnd() - .5) * S.spread * S.v * .5;
      if (u.r && u.r.hot > 0) { u.r.hot--; T = { ...T, dmg: T.dmg * 2, knock: T.knock * 1.35 }; }
      this.shots.push({ k: S.kind, S, T, src: u, team: u.team, heal, x: [x, y, z], o: [x, y, z], v: [sin(a) * S.v, vy, cos(a) * S.v], g, r: S.r, life: 4, spin: this.rnd() * 6, fuse: S.fuse || 0, hit: null });
      this.emit('fire', u, S.kind);
      if (T.style === 'gun') { const k = T.burst ? .35 : 2.4; this.recoil(u, k); }
    }
    recoil(u, k) { const fx = sin(u.yaw) * k * DT, fz = cos(u.yaw) * k * DT; for (const i of [CHEST, HR, TIP, HEAD]) { u.p[i * 3] += fx; u.p[i * 3 + 2] += fz; } }

    perk(u, tg, d) {
      const T = u.T, X = u.x, done = () => { u.perk = T.perkCd; this.emit('perk', u, T.perk); };
      const cone = (r, c, f) => { for (const v of this.foes(u)) { const dx = v.x[3] - X[3], dz = v.x[5] - X[5], q = hypot(dx, dz) || .01; if (q < r && (sin(u.yaw) * dx + cos(u.yaw) * dz) / q > c) f(v, dx / q, dz / q, q); } };
      switch (T.perk) {
        case 'puddle': if (d < 3.2) { this.zones.push({ k: 'puddle', x: X[6] + sin(u.yaw) * 1.6, z: X[8] + cos(u.yaw) * 1.6, r: 1.35, team: u.team, t: 6, by: u }); done(); } break;
        case 'charge': if (d > 2.6 && d < 10 && !u.way) { u.charge = .95; u.hitset = new Set(); done(); } break;
        case 'flash': if (d < 5) { cone(5.4, .35, v => { v.stun = 1.5 * (v.T.mass > 3 ? .4 : 1); v.atk = 0; this.emit('fx', v, 'stun'); }); done(); } break;
        case 'bore': if (d < 5) { cone(5.2, -.2, v => { v.sleep = 2.7 * (v.T.mass > 3 ? .35 : 1); v.atk = 0; this.emit('fx', v, 'zzz'); }); done(); } break;
        case 'fork': if (!u.clone && u.forks < 3 && d < 14) {
          const a = u.yaw + (u.forks % 2 ? 1.6 : -1.6), v = this.add(T.id, u.team, X[6] + sin(a) * .8, X[8] + cos(a) * .8);
          v.clone = true; v.max = v.hp = T.hp * .42; v.yaw = u.yaw; this.pose(v, X[6] + sin(a) * .8, X[8] + cos(a) * .8); u.forks++; done(); this.emit('poof', [v.x[3], v.x[4], v.x[5]]);
        } break;
        case 'leap': if (d > 3.5 && d < 11 && !u.way) { const dx = (tg.x[3] - X[3]) / d, dz = (tg.x[5] - X[5]) / d, k = Math.min(7, d * .8); for (let i = 0; i < N; i++) { u.p[i * 3] -= dx * k * DT; u.p[i * 3 + 1] -= 4.6 * DT; u.p[i * 3 + 2] -= dz * k * DT; } u.air = .55; u.cd = .25; done(); } break;
        case 'allhands': if (d < 4.6) {
          done(); this.emit('slam', [X[6], 0, X[8]], 4.4);
          for (const v of this.foes(u)) { const dx = v.x[3] - X[3], dz = v.x[5] - X[5], q = hypot(dx, dz) || 1; if (q < 4.4) { this.push(v, dx / q * 6, 6.5, dz / q * 6); this.hurt(v, 34, u); } }
          for (const v of this.units) if (v.alive && v.team === u.team && v !== u && this.dist(u, v) < 9) { v.buff = 5; this.emit('fx', v, 'buff'); }
        } break;
      }
    }
    chargeHits(u) {
      const X = u.x;
      for (const v of this.foes(u)) if (!u.hitset.has(v) && hypot(v.x[3] - X[3], v.x[5] - X[5]) < .95 * Math.max(u.s, v.s)) {
        u.hitset.add(v); const a = u.yaw + (this.rnd() - .5) * .8; this.push(v, sin(a) * 8.5, 4.5, cos(a) * 8.5, HIP); this.hurt(v, 34, u); this.emit('hit', [v.x[3], v.x[4], v.x[5]], 34, u); if (v.T.mass > 3) u.charge = 0;
      }
    }
    strikeContact(u) {
      const T = u.T; if (T.shot) return; const X = u.x, a = HR * 3, b = TIP * 3;
      for (const v of this.units) {
        if (v.team === u.team || !v.alive || u.hitset.has(v)) continue;
        if (Math.abs(v.x[3] - X[3]) + Math.abs(v.x[5] - X[5]) > T.range * 1.6 + 2) continue;
        for (const i of [CHEST, HEAD, HIP]) {
          const k = i * 3, q = segPt(X, a, b, v.x[k], v.x[k + 1], v.x[k + 2]);
          if (q < (RAD[i] + .17) * v.s + (u.s - 1) * .2) {
            u.hitset.add(v); const f = [sin(u.yaw), cos(u.yaw)], dm = T.dmg * (.8 + this.rnd() * .4) * (i === HEAD ? 1.25 : 1), kn = T.knock;
            let sx = f[0], sz = f[1]; if (T.style === 'side') { sx += f[1] * .45; sz -= f[0] * .45; }
            this.push(v, sx * kn, kn * (T.w === 'club' ? .75 : .32), sz * kn, i); if (T.hitFx) this.applyFx(T.hitFx, v, u); this.hurt(v, dm, u);
            this.emit('hit', [v.x[k], v.x[k + 1], v.x[k + 2]], dm, u); break;
          }
        }
        if (u.hitset.size >= (T.style === 'side' ? 6 : T.s > 1.4 ? 6 : 2)) break;
      }
    }

    // ---- muscles
    drive(u) {
      const X = u.x, P = u.p, s = u.s, T = u.T, m = u.mus, fx = sin(u.yaw), fz = cos(u.yaw), rx = -fz, rz = fx, tm = this.t + u.seedf;
      const mvx = u.mvx || 0, mvz = u.mvz || 0;
      if (u.air > 0) u.air -= DT;
      const pull = (i, tx, ty, tz, k, d) => {
        const j = i * 3; k *= m; d *= m;
        const vx = (X[j] - P[j]) * (1 - d) + (tx - X[j]) * k, vy = (X[j + 1] - P[j + 1]) * (1 - d) + (ty - X[j + 1]) * k, vz = (X[j + 2] - P[j + 2]) * (1 - d) + (tz - X[j + 2]) * k;
        P[j] = X[j] - vx; P[j + 1] = X[j + 1] - vy; P[j + 2] = X[j + 2] - vz;
      };
      const hx = X[6], hy = X[7], hz = X[8], g = this.groundAt(hx, hy, hz), fly = u.fly > 0 ? 2.3 : 0, sup = (hy - g < LEG * s * 1.3 || fly > 0) && !(u.air > 0), sp = hypot(mvx, mvz);
      u.speedNow += (sp - u.speedNow) * .1; const run = Math.min(1, u.speedNow / 3);
      if (sup) {
        u.phase += (.05 + u.speedNow * .062 / s) * (u.freeze > 0 ? 0 : 1);
        const bob = Math.abs(sin(u.phase)) * .07 * run * s;
        const j = 6, vx = X[6] - P[6], vz = X[8] - P[8], c = .14 * m; P[6] = X[6] - (vx + (mvx * DT - vx) * c); P[8] = X[8] - (vz + (mvz * DT - vz) * c);
        const vy = (X[7] - P[7]) * (1 - .2 * m) + (g + LEG * .96 * s + bob + fly - X[7]) * .1 * m; P[7] = X[7] - vy;
      }
      const k = sup ? 1 : .15, sw = sin(u.phase), wob = .09 * s, lean = run * .16 * s;
      const w1 = sin(tm * 2.3) * wob + sw * .07 * s * run, w2 = cos(tm * 1.7) * wob * .7;
      const cx = hx + fx * (lean + w2) + rx * w1, cz = hz + fz * (lean + w2) + rz * w1;
      pull(CHEST, cx, hy + TORSO * s, cz, .13 * k, .16 * k);
      pull(HEAD, cx + fx * (lean * .5 + .03) + rx * w1 * .9, X[4] + NECK * s, cz + fz * (lean * .5 + .03) + rz * w1 * .9, .12 * k, .14 * k);
      if (sup) for (let q = 0; q < 2; q++) {
        const i = q ? FR : FL, sd = (q ? .14 : -.14) * s, ph = u.phase + (q ? Math.PI : 0), st = cos(ph) * .42 * run * s, mv = sp > .1 ? 1 / sp : 0;
        const lx = sp > .1 ? mvx * mv : fx, lz = sp > .1 ? mvz * mv : fz;
        if (T.style === 'kick' && q && u.atk) { const f = u.atk === 1 ? -.55 : .85; pull(i, hx + rx * sd + fx * f * s, g + (u.atk === 1 ? .3 : .55) * s, hz + rz * sd + fz * f * s, .4, .4); continue; }
        pull(i, hx + rx * sd + lx * st, fly ? hy - .78 * s : g + .06 * s + Math.max(0, -sin(ph)) * .34 * run * s, hz + rz * sd + lz * st, .3, .35);
      }
      // hands and weapon, in body space: right, up, forward
      const C = 3, L = T.L, tg = u.tgt; let hr, hl, tp, ka = .16, kt = .14;
      const wave = sin(u.phase * 1.0 + 1) * .16;
      switch (u.atk ? T.style + u.atk : 'idle') {
        case 'over1': case 'throw1': hr = [.2, .45, -.18]; tp = [.1, .9, -.75]; ka = .3; kt = .25; break;
        case 'over2': hr = [.05, -.05, .68]; tp = [0, -.25, 1]; ka = .42; kt = .5; break;
        case 'throw2': hr = [.05, .15, .72]; tp = [0, .3, 1]; ka = .5; kt = .3; break;
        case 'side1': hr = [.62, .1, -.12]; tp = [1, .25, -.5]; ka = .3; kt = .3; break;
        case 'side2': { const q = 1 - u.atkT / .3; hr = [.45 - q * .8, 0, .6]; tp = [1 - q * 2.1, .02, .9 - Math.abs(q - .5) * .5]; ka = .4; kt = .45; break; }
        case 'poke1': hr = [.25, .0, -.12]; tp = [0, .02, 1]; ka = .35; kt = .4; break;
        case 'poke2': hr = [.05, .02, .74]; tp = [0, -.03, 1]; ka = .5; kt = .5; break;
        case 'punch1': hr = [.35, .05, -.15]; tp = [.1, .4, .6]; ka = .32; break;
        case 'punch2': hr = [0, .06, .76]; tp = [0, .1, 1]; ka = .5; kt = .5; break;
        case 'rope1': { const a = u.atkT * 24; hr = [.25, .6, 0]; tp = [sin(a), .3, cos(a)]; ka = .3; kt = .22; break; }
        case 'rope2': hr = [0, .05, .7]; tp = [0, -.1, 1]; ka = .45; kt = .42; break;
        default:
          if (T.style === 'gun') { hr = [.12, -.12, .42]; tp = [0, .06, 1]; ka = .25; kt = .3; }
          else if (T.style === 'poke' && L > 1) { hr = [.28, -.25, .2]; tp = [0, .25, 1]; }
          else if (T.perk === 'shield') { hr = [.06, .02, .46]; tp = [0, 1, .15]; ka = .25; }
          else if (T.style === 'rope') { hr = [.3, .1, .3]; tp = null; }
          else if (u.charge > 0) { hr = [0, -.1, .7]; tp = [0, 0, 1]; ka = .4; kt = .4; }
          else { hr = [.32, -.12 + wave * run, .34]; tp = [.1, .85, .45]; }
      }
      if (T.two || T.style === 'gun') hl = null; else hl = u.atk === 2 ? [-.45, -.05, -.1] : [-.34, -.05 - wave * run + run * .25, .34 + run * .15];
      if (u.freeze > 0) { hr = [.6, .35, .1]; hl = [-.6, .35, .1]; }
      if (this.over && this.over.winner === u.team) { const j = sin(tm * 9 + u.seedf) * .12; hr = [.3, .62 + j, .1]; hl = [-.3, .62 - j, .1]; tp = [.1, 1, .1]; if (sup && sin(tm * 6 + u.seedf * 7) > .96) P[7] -= .035; }
      const B = (v, q) => [X[C] + (rx * v[0] + fx * v[2]) * q, X[C + 1] + v[1] * q, X[C + 2] + (rz * v[0] + fz * v[2]) * q];
      let t = B(hr, s); pull(HR, t[0], t[1], t[2], ka, .3);
      if (tp) {
        const n = hypot(tp[0], tp[1], tp[2]), h = HR * 3; let dx = (rx * tp[0] + fx * tp[2]) / n, dy = tp[1] / n, dz = (rz * tp[0] + fz * tp[2]) / n;
        if (tg && ((u.atk === 2 && T.style !== 'side') || T.style === 'gun') && !T.shot || (tg && T.style === 'gun')) {
          const ax = tg.x[3] - X[h], ay = tg.x[4] - X[h + 1], az = tg.x[5] - X[h + 2], q = hypot(ax, ay, az) || 1; if (ax * fx + az * fz > 0) { dx = ax / q; dy = ay / q; dz = az / q; }
        }
        pull(TIP, X[h] + dx * L, X[h + 1] + dy * L, X[h + 2] + dz * L, kt, .25);
        if (T.two || T.style === 'gun') { const q = T.two ? .32 : .5; pull(HL, X[h] + dx * L * q - rx * .04, X[h + 1] + dy * L * q, X[h + 2] + dz * L * q - rz * .04, .35, .35); }
      }
      if (hl) { t = B(hl, s); pull(HL, t[0], t[1], t[2], .14, .25); }
      if (u.bugs > 0) for (const i of [HL, HR, HEAD]) for (let c = 0; c < 3; c++) P[i * 3 + c] += (this.rnd() - .5) * .06;
    }

    integrate(u) {
      const X = u.x, P = u.p, dm = u.alive ? .992 : .985;
      for (let i = 0; i < 24; i += 3) {
        let vx = (X[i] - P[i]) * dm, vy = (X[i + 1] - P[i + 1]) * dm, vz = (X[i + 2] - P[i + 2]) * dm;
        const v2 = vx * vx + vy * vy + vz * vz; if (v2 > .16) { const k = .4 / Math.sqrt(v2); vx *= k; vy *= k; vz *= k; }
        P[i] = X[i]; P[i + 1] = X[i + 1]; P[i + 2] = X[i + 2];
        X[i] += vx; X[i + 1] += vy - G; X[i + 2] += vz;
      }
    }
    solve(u) {
      const s = u.s, c = this.link.bind(this, u.x, u.W);
      c(HEAD, CHEST, NECK * s, 0); c(CHEST, HIP, TORSO * s, 0); c(HEAD, HIP, (NECK + TORSO) * .78 * s, 2);
      c(CHEST, HL, ARM * s, 1); c(CHEST, HR, ARM * s, 1); c(CHEST, HL, .24 * s, 2); c(CHEST, HR, .24 * s, 2);
      c(HIP, FL, LEG * s, 1); c(HIP, FR, LEG * s, 1); c(HIP, FL, .3 * s, 2); c(HIP, FR, .3 * s, 2);
      c(CHEST, FL, .7 * s, 2); c(CHEST, FR, .7 * s, 2); c(FL, FR, .16 * s, 2);
      c(HR, TIP, u.T.L, u.T.style === 'rope' ? 1 : 0); c(CHEST, TIP, .34 * s, 2); c(HEAD, TIP, .3 * s, 2);
      if (!u.alive && u.T.two) c(HL, HR, .9 * s, 1);
    }
    link(X, W, a, b, L, mode) {
      const i = a * 3, j = b * 3, dx = X[j] - X[i], dy = X[j + 1] - X[i + 1], dz = X[j + 2] - X[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4;
      if ((mode === 1 && d <= L) || (mode === 2 && d >= L)) return;
      const f = (d - L) / d / (W[a] + W[b]), wa = f * W[a], wb = f * W[b];
      X[i] += dx * wa; X[i + 1] += dy * wa; X[i + 2] += dz * wa; X[j] -= dx * wb; X[j + 1] -= dy * wb; X[j + 2] -= dz * wb;
    }
    collideWorld(u) {
      const X = u.x, P = u.p, m = this.map, W = m.w / 2, D = m.d / 2;
      for (let q = 0; q < N; q++) {
        const i = q * 3, r = RAD[q] * u.s;
        if (m.walls) {
          const w = W - r, d = D - r;
          if (X[i] > w) { X[i] = w; } else if (X[i] < -w) X[i] = -w; if (X[i + 2] > d) X[i + 2] = d; else if (X[i + 2] < -d) X[i + 2] = -d;
        }
        const fl = this.floorAt(X[i], X[i + 2]);
        if (fl === 0 && X[i + 1] < r && X[i + 1] > -1.2) { X[i + 1] = r; const f = u.alive && u.mus > .5 ? .25 : .32; P[i] += (X[i] - P[i]) * f; P[i + 2] += (X[i + 2] - P[i + 2]) * f; }
        if (X[i + 1] < 3.4) for (const b of m.boxes) {
          const dx = X[i] - b.x, dz = X[i + 2] - b.z, ex = b.w / 2 + r - Math.abs(dx), ez = b.d / 2 + r - Math.abs(dz), ey = b.h + r - X[i + 1];
          if (ex <= 0 || ez <= 0 || ey <= 0) continue;
          if (ey < ex && ey < ez) { X[i + 1] += ey; P[i] += (X[i] - P[i]) * .3; P[i + 2] += (X[i + 2] - P[i + 2]) * .3; }
          else if (ex < ez) X[i] += dx > 0 ? ex : -ex; else X[i + 2] += dz > 0 ? ez : -ez;
        }
      }
    }
    collideUnits() {
      const U = this.units, n = U.length;
      for (let a = 0; a < n; a++) {
        const u = U[a]; if (u.asleep && !u.alive) continue; const X = u.x;
        for (let b = 0; b < n; b++) {
          if (b === a) continue; const v = U[b]; if (b < a && !(v.asleep && !v.alive)) continue;
          const Y = v.x, dx0 = X[6] - Y[6], dz0 = X[8] - Y[8]; if (dx0 * dx0 + dz0 * dz0 > 4 * u.s * v.s) continue;
          if (!u.alive !== !v.alive) continue; // the living step over the fallen
          const ma = u.T.mass, mb = v.T.mass, fa = mb / (ma + mb), fb = 1 - fa;
          for (const i of [3, 6]) for (const j of [3, 6]) {
            const dx = X[i] - Y[j], dy = X[i + 1] - Y[j + 1], dz = X[i + 2] - Y[j + 2], R = .27 * (u.s + v.s), d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= R * R || d2 < 1e-6) continue; const d = Math.sqrt(d2), k = (R - d) / d * .4;
            X[i] += dx * k * fa; X[i + 1] += dy * k * fa * .3; X[i + 2] += dz * k * fa; if (!v.asleep) { Y[j] -= dx * k * fb; Y[j + 1] -= dy * k * fb * .3; Y[j + 2] -= dz * k * fb; }
          }
        }
      }
    }
    after(u) {
      const X = u.x, f = u.f;
      // carry the facing vector along with the torso, so ragdolls keep a sensible front
      let ax = X[3] - X[6], ay = X[4] - X[7], az = X[5] - X[8]; const n = hypot(ax, ay, az) || 1; ax /= n; ay /= n; az /= n;
      if (u.alive && u.mus > .2) { const k = .25 * u.mus; f[0] += (sin(u.yaw) - f[0]) * k; f[1] += (0 - f[1]) * k; f[2] += (cos(u.yaw) - f[2]) * k; }
      const d = f[0] * ax + f[1] * ay + f[2] * az; f[0] -= ax * d; f[1] -= ay * d; f[2] -= az * d; const l = hypot(f[0], f[1], f[2]);
      if (l < .05) { f[0] = -az; f[1] = 0; f[2] = ax; } else { f[0] /= l; f[1] /= l; f[2] /= l; }
      if (X[7] < -9) { if (u.alive) { const by = u.alive ? u.lastHit : null; this.ko(u, by, 'fall'); } if (X[7] < -30) u.asleep = true; return; }
      if (!u.alive) { const O = u.o; let mv = 0; for (let i = 0; i < 24; i++) mv = Math.max(mv, Math.abs(X[i] - O[i])); if (mv < .004) { if (++u.still > 40) { u.asleep = true; u.o.set(X); u.p.set(X); } } else u.still = 0; }
    }

    // ---- projectiles
    stepShots() {
      const S = this.shots; let w = 0;
      for (const p of S) {
        p.o[0] = p.x[0]; p.o[1] = p.x[1]; p.o[2] = p.x[2]; p.life -= DT; p.v[1] -= p.g * DT;
        for (let c = 0; c < 3; c++) p.x[c] += p.v[c] * DT;
        if (this.shotHit(p) || p.life <= 0 || p.x[1] < -20) continue; S[w++] = p;
      }
      S.length = w;
    }
    shotHit(p) {
      const T = p.T, x = p.x;
      if (p.fuse) { p.fuse -= DT; if (p.fuse <= 0) { this.boom(x[0], x[1], x[2], p.S.boom, T.dmg, T.knock, p.team, p.src); return true; } }
      for (const v of this.units) {
        if (!v.alive || (p.heal ? v.team !== p.team || v === p.src : v.team === p.team) || (p.hit && p.hit.has(v))) continue;
        const X = v.x; if (Math.abs(X[3] - x[0]) > 2.2 || Math.abs(X[5] - x[2]) > 2.2) continue;
        for (const i of [CHEST, HEAD, HIP]) {
          const k = i * 3, R = (RAD[i] + .08) * v.s + p.r, dx = X[k] - x[0], dy = X[k + 1] - x[1], dz = X[k + 2] - x[2];
          if (dx * dx + dy * dy + dz * dz > R * R) continue;
          if (v.shield > 0 && !p.heal) { p.v[0] *= -1; p.v[2] *= -1; p.v[1] = Math.abs(p.v[1]) * .4 + 1.5; p.team = v.team; p.src = v; p.hit = null; p.life = 3; this.emit('block', x.slice(), v); return false; }
          if (p.heal) { if (this.rec) this.rec.heal(Math.min(v.max - v.hp, T.heal), p.src); v.hp = Math.min(v.max, v.hp + T.heal); v.bugs = 0; this.emit('fx', v, 'heal'); p.src.dealt += T.heal * .5; return true; }
          const h = hypot(p.v[0], p.v[2]) || 1, vx = p.v[0] / h, vz = p.v[2] / h;
          if (p.S.boom) { this.boom(x[0], x[1], x[2], p.S.boom, T.dmg, T.knock, p.team, p.src); return true; }
          if (v.T.perk === 'shield' && !v.down && !v.stun && !v.freeze && !v.sleep && sin(v.yaw) * vx + cos(v.yaw) * vz < -.3 && this.rnd() < .72) { this.emit('block', x.slice(), v); this.push(v, vx * T.knock * .4, 0, vz * T.knock * .4); if (p.S.fx === 'bugs') this.splat(p); return true; }
          this.push(v, vx * T.knock, T.knock * .3, vz * T.knock, i);
          if (p.S.fx === 'bugs') { this.splat(p); }
          else if (p.S.fx) this.applyFx(p.S.fx, v, p.src);
          this.emit('hit', x.slice(), T.dmg, p.src, p.k); v.lastHit = p.src;
          this.hurt(v, T.dmg * (.85 + this.rnd() * .3) * (i === HEAD ? 1.3 : 1), p.src);
          if (p.S.chain && (p.n = (p.n || 0) + 1) < p.S.chain) { // off one person and on to the next
            (p.hit = p.hit || new Set()).add(v); let nt = null, m = 7; for (const e of this.units) if (e.alive && e.team !== p.team && !p.hit.has(e)) { const q = hypot(e.x[3] - x[0], e.x[5] - x[2]); if (q < m) { m = q; nt = e; } }
            if (!nt) return true; const sp = 13, t = Math.max(.12, m / sp); p.v = [(nt.x[3] - x[0]) / t, (nt.x[4] - x[1]) / t + .5 * p.g * t, (nt.x[5] - x[2]) / t]; p.life = 2; this.emit('squeak', x.slice()); return false;
          }
          if (p.S.pierce) { (p.hit = p.hit || new Set()).add(v); p.v[0] *= .82; p.v[2] *= .82; return false; }
          return true;
        }
      }
      let land = false, nx = 0, nz = 0; const m = this.map;
      if (this.floorAt(x[0], x[2]) === 0 && x[1] < p.r && x[1] > -1) { land = true; x[1] = p.r; }
      if (m.walls) { if (Math.abs(x[0]) > m.w / 2 - p.r) nx = -Math.sign(x[0]); if (Math.abs(x[2]) > m.d / 2 - p.r) nz = -Math.sign(x[2]); }
      for (const b of m.boxes) { const dx = x[0] - b.x, dz = x[2] - b.z, ex = b.w / 2 + p.r * .6 - Math.abs(dx), ez = b.d / 2 + p.r * .6 - Math.abs(dz), ey = b.h + p.r * .6 - x[1]; if (ex > 0 && ez > 0 && ey > 0) { if (ey < ex && ey < ez) land = true; else if (ex < ez) nx = Math.sign(dx) || 1; else nz = Math.sign(dz) || 1; } }
      if (!land && !nx && !nz) return false;
      if (p.fuse) { if (land) { p.v[1] = Math.abs(p.v[1]) * .5; p.v[0] *= .6; p.v[2] *= .6; if (p.v[1] > 1) this.emit('squeak', x.slice()); } if (nx) p.v[0] = nx * Math.abs(p.v[0]) * .5; if (nz) p.v[2] = nz * Math.abs(p.v[2]) * .5; return false; }
      if (p.S.boom) { this.boom(x[0], x[1], x[2], p.S.boom, T.dmg, T.knock, p.team, p.src); return true; }
      if (p.S.fx === 'bugs') this.splat(p);
      if (p.k === 'chair' && this.props.length < 26) { const q = this.addProp('chair', x[0], x[2], Math.max(.45, x[1])); q.p[0] = q.x[0] - p.v[0] * DT * .4; q.p[2] = q.x[2] - p.v[2] * DT * .4; q.w = [6, 1, 4]; }
      this.emit('land', x.slice(), p.k); return true;
    }
    splat(p) {
      this.emit('splat', p.x.slice(), p.k); this.zones.push({ k: 'bugs', x: p.x[0], z: p.x[2], r: 1.7, team: p.team, t: 4.5, by: p.src });
    }
    stepZones() {
      for (const z of this.zones) {
        z.t -= DT;
        for (const v of this.units) {
          if (z.k === 'camp') { if (v.alive && v.team === z.team && v.hp < v.max && hypot(v.x[6] - z.x, v.x[8] - z.z) < z.r) v.hp = Math.min(v.max, v.hp + 26 * DT); continue; }
          if (!v.alive || v.team === z.team || hypot(v.x[6] - z.x, v.x[8] - z.z) > z.r || v.x[7] > 1.6 * v.s) continue;
          if (z.k === 'bugs') { v.bugs = Math.max(v.bugs, 1.6); v.bugBy = z.by; }
          else if (v.slip <= 0 && !v.down) { v.slip = 3; if (this.rnd() < (v.T.mass > 3 ? .15 : .7)) { const X = v.x, P = v.p, a = v.yaw; for (const i of [FL, FR]) { P[i * 3] -= sin(a) * 6 * DT; P[i * 3 + 1] -= 4 * DT; P[i * 3 + 2] -= cos(a) * 6 * DT; } v.down = 1.3; this.emit('fx', v, 'slipup'); this.hurt(v, 14, z.by); } }
        }
      }
      this.zones = this.zones.filter(z => z.t > 0);
    }

    // ---- loose furniture: single spheres with a painted-on spin
    stepProps() {
      const m = this.map;
      for (const p of this.props) {
        const x = p.x, P = p.p; p.o = x.slice(); if (x[1] < -30) continue;
        for (let c = 0; c < 3; c++) { const v = (x[c] - P[c]) * .985; P[c] = x[c]; x[c] += v; } x[1] -= G;
        for (const u of this.units) if (u.alive || !u.asleep) { const X = u.x; if (Math.abs(X[6] - x[0]) > 1.4 || Math.abs(X[8] - x[2]) > 1.4) continue; for (const i of [6, 15, 18]) { const dx = x[0] - X[i], dy = x[1] - X[i + 1], dz = x[2] - X[i + 2], R = p.r + .16 * u.s, d = hypot(dx, dy, dz) || 1; if (d < R) { const k = (R - d) / d * .5; x[0] += dx * k; x[2] += dz * k; p.w[0] += dz * k * 6; p.w[2] -= dx * k * 6; } } }
        const fl = this.floorAt(x[0], x[2]);
        if (fl === 0 && x[1] < p.r && x[1] > -1) { x[1] = p.r; const vy = P[1] - x[1]; P[1] = x[1] - Math.max(0, vy) * .35; P[0] += (x[0] - P[0]) * .1; P[2] += (x[2] - P[2]) * .1; p.w[0] *= .86; p.w[1] *= .92; p.w[2] *= .86; p.up = (p.up || 0) + 1; } else p.up = 0;
        if (m.walls) { x[0] = clamp(x[0], -m.w / 2 + p.r, m.w / 2 - p.r); x[2] = clamp(x[2], -m.d / 2 + p.r, m.d / 2 - p.r); }
        for (const b of m.boxes) { const dx = x[0] - b.x, dz = x[2] - b.z, ex = b.w / 2 + p.r - Math.abs(dx), ez = b.d / 2 + p.r - Math.abs(dz), ey = b.h + p.r - x[1]; if (ex > 0 && ez > 0 && ey > 0) { if (ey < ex && ey < ez) x[1] += ey; else if (ex < ez) x[0] += dx > 0 ? ex : -ex; else x[2] += dz > 0 ? ez : -ez; } }
        spin(p.q, p.w);
      }
    }
  }

  function spin(q, w) {
    const h = DT / 2, [x, y, z, s] = q; q[0] += h * (w[0] * s + w[1] * z - w[2] * y); q[1] += h * (w[1] * s + w[2] * x - w[0] * z); q[2] += h * (w[2] * s + w[0] * y - w[1] * x); q[3] -= h * (w[0] * x + w[1] * y + w[2] * z);
    const n = hypot(q[0], q[1], q[2], q[3]); for (let i = 0; i < 4; i++) q[i] /= n;
  }
  function segPt(X, a, b, x, y, z) {
    const dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], l = dx * dx + dy * dy + dz * dz || 1e-6;
    const t = clamp(((x - X[a]) * dx + (y - X[a + 1]) * dy + (z - X[a + 2]) * dz) / l, 0, 1);
    return hypot(x - X[a] - dx * t, y - X[a + 1] - dy * t, z - X[a + 2] - dz * t);
  }
  function segBox(ax, az, bx, bz, b, pad) {
    const x0 = b.x - b.w / 2 - pad, x1 = b.x + b.w / 2 + pad, z0 = b.z - b.d / 2 - pad, z1 = b.z + b.d / 2 + pad, dx = bx - ax, dz = bz - az; let t0 = 0, t1 = 1;
    for (const [p, d, lo, hi] of [[ax, dx, x0, x1], [az, dz, z0, z1]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return null; continue; }
      let a = (lo - p) / d, c = (hi - p) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return null;
    }
    return t0;
  }
  root.TRIG = { sin, cos };
  root.Sim = Sim; root.PART = { HEAD, CHEST, HIP, HL, HR, FL, FR, TIP }; root.DT = DT;
})(typeof window !== 'undefined' ? window : globalThis);
