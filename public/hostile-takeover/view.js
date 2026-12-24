// Hostile Takeover: drawing. Reads the simulation, never changes it.
(function () {
  const T = THREE, M = MODELS, { HEAD, CHEST, HIP, HL, HR, FL, FR, TIP } = PART;
  const TEAM = [0x2f6bff, 0xff4a36, 0x00a37a, 0x7a2fb0, 0x2a2c33, 0x2a2c33, 0x2a2c33, 0x2a2c33], SKIN = [0xf6cfa8, 0xe8b088, 0xc68658, 0x9a6038, 0x6e4227, 0xf9dcc0];
  const V = () => new T.Vector3(), _m = new T.Matrix4(), _c = new T.Color(), _s = V(), _q = new T.Quaternion();
  const mat = new T.MeshLambertMaterial({ vertexColors: true }), geos = {};
  const geo = (set, k) => geos[set + k] || (geos[set + k] = M.merge(M[set][k]));

  // A pool of instances of one model, refilled every frame.
  class Pool {
    constructor(scene, g, cap, shadow = true) { this.mesh = new T.InstancedMesh(g, mat, cap); this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.castShadow = shadow; this.mesh.receiveShadow = false; this.mesh.setColorAt(0, _c.setHex(0xffffff)); this.cap = cap; this.n = 0; this.mesh.count = 0; scene.add(this.mesh); }
    put(m, c) { if (this.n >= this.cap) return; this.mesh.setMatrixAt(this.n, m); this.mesh.instanceColor.setXYZ(this.n, c ? c.r : 1, c ? c.g : 1, c ? c.b : 1); this.n++; }
    flush() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; } this.n = 0; }
  }

  // Draws fighters. Two of these exist: one for the arena, one for the hiring-card portraits.
  class Crew {
    constructor(scene, cap) { this.scene = scene; this.cap = cap; this.pools = {}; this.P = Array.from({ length: 8 }, V); for (const k of ['a', 'b', 'c', 'd', 'x', 'y', 'z', 'sh', 'el', 'f']) this[k] = V(); }
    pool(set, k, n = this.cap) { const id = set + k; return this.pools[id] || (this.pools[id] = new Pool(this.scene, geo(set, k), n)); }
    basis(o, up, fwd, s, sy = s, sz = s) { const { x, y, z } = this; y.copy(up).normalize(); z.copy(fwd).addScaledVector(y, -fwd.dot(y)); if (z.lengthSq() < 1e-6) z.set(y.y, -y.x, .01); z.normalize(); x.crossVectors(y, z); return _m.makeBasis(x, y, z).scale(_s.set(s, sy, sz)).setPosition(o); }
    limb(a, b, r, c) { const { d } = this; d.subVectors(b, a); const l = d.length() || .01; this.c.addVectors(a, b).multiplyScalar(.5); this.pool('BODY', 'limb', this.cap * 8).put(this.basis(this.c, d, this.f, r * 2, l / 3.7, r * 2), c); }
    joint(a, b, L, pole, out) { const { d } = this; d.subVectors(b, a); const l = Math.min(d.length(), L * 1.98), h = Math.sqrt(Math.max(0, L * L - l * l / 4)); d.normalize(); this.c.copy(pole).addScaledVector(d, -pole.dot(d)); if (this.c.lengthSq() < 1e-5) this.c.set(0, 1, 0); this.c.normalize(); return out.addVectors(a, b).multiplyScalar(.5).addScaledVector(this.c, h); }
    draw(u, al) {
      const { P, f } = this, T_ = u.T, s = u.s, lk = T_.look, X = u.x, O = u.o;
      for (let i = 0; i < 8; i++) { const j = i * 3; P[i].set(O[j] + (X[j] - O[j]) * al, O[j + 1] + (X[j + 1] - O[j + 1]) * al, O[j + 2] + (X[j + 2] - O[j + 2]) * al); }
      f.set(u.f[0], u.f[1], u.f[2]);
      const C = u.col || (u.col = this.colors(u)), up = this.a.subVectors(P[CHEST], P[HIP]).normalize().clone(), right = V().crossVectors(f, up).normalize();
      const flash = u.freeze > 0 ? this.ice : null;
      const cs = flash || C.suit, belly = (lk.belly || 1) * s;
      const tm = this.basis(P[HIP], up, f, belly, s, belly); this.pool('BODY', 'torso').put(tm, cs); this.pool('BODY', 'front').put(tm); this.pool('BODY', 'tie').put(tm, C.tie);
      const hu = this.b.subVectors(P[HEAD], P[CHEST]).normalize().lerp(up, .35).clone(), hs = s * 1.12;
      const hm = this.basis(P[HEAD], hu, f, hs); this.pool('BODY', 'head').put(hm, flash || C.skin); this.pool('BODY', u.alive && !(u.sleep > 0) ? 'face' : 'dead').put(hm);
      if (lk.hair) this.pool('HAIR', lk.hair).put(hm, C.hair); if (lk.beard) this.pool('HAIR', 'beard').put(hm, C.hair); if (lk.hat) this.pool('HATS', lk.hat).put(hm);
      if (lk.gear || lk.plaid) { this.basis(P[HIP], up, f, belly, s, belly); if (lk.gear) this.pool('GEAR', lk.gear, 8).put(_m); if (lk.plaid) this.pool('GEAR', 'plaid', 8).put(_m); }
      for (const q of [-1, 1]) {
        const hand = P[q > 0 ? HR : HL], foot = P[q > 0 ? FR : FL]; const pole = this.a.copy(f).multiplyScalar(-.4).addScaledVector(up, -.8).addScaledVector(right, q * .7).clone();
        this.sh.copy(P[CHEST]).addScaledVector(right, q * .25 * belly).addScaledVector(up, -.02 * s); this.joint(this.sh, hand, .4 * s, pole, this.el);
        this.limb(this.sh, this.el, .082 * s, cs); this.limb(this.el, hand, .07 * s, cs); _m.makeScale(s, s, s).setPosition(hand); this.pool('BODY', 'hand', this.cap * 2).put(_m, flash || C.skin);
        this.sh.copy(P[HIP]).addScaledVector(right, q * .11 * belly); this.joint(this.sh, foot, .43 * s, f, this.el);
        this.limb(this.sh, this.el, .1 * s, flash || C.pants); this.limb(this.el, foot, .085 * s, flash || C.pants);
        this.basis(foot, this.a.subVectors(this.el, foot).lerp(up, .6), f, s); this.pool('BODY', 'shoe', this.cap * 2).put(_m);
      }
      const w = this.a.subVectors(P[TIP], P[HR]).clone(), l = w.length() || .01, ws = Math.sqrt(s), hide = T_.shot && T_.style === 'throw' && u.atk === 2 && !['stamp', 'gavel', 'swatches', 'pitchfork'].includes(T_.w);
      if (!hide && u.alive !== undefined) { const front = T_.style === 'side' && u.atk === 2 ? this.c.copy(right).negate() : f; this.basis(P[HR], w, front, ws, T_.style === 'rope' ? l / T_.L * ws : ws, ws); this.pool('WEAPONS', T_.w).put(_m); }
    }
    get ice() { return this._ice || (this._ice = new T.Color(0x9fdcff)); }
    colors(u) {
      const lk = u.T.look, h = {}, j = (u.seedf % 1 - .5) * .08; _c.getHSL(h);
      h.suit = new T.Color(TEAM[u.team]).lerp(new T.Color(lk.lite ? 0xffffff : 0x0c1230), lk.lite || .22).offsetHSL(0, 0, j * .6); h.pants = new T.Color(TEAM[u.team]).lerp(new T.Color(0x161a26), .72); if (lk.suit) h.suit = new T.Color(TEAM[u.team]).lerp(new T.Color(lk.suit), .62); if (lk.pants) h.pants = new T.Color(lk.pants);
      h.skin = new T.Color(lk.metal || SKIN[u.T.secret ? 1 : u.skin]); h.hair = new T.Color(lk.hc || 0x333333); h.tie = new T.Color(u.T.d.tie); return h;
    }
    flush() { for (const k in this.pools) this.pools[k].flush(); }
  }

  const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...rep); } return t; };

  class View {
    constructor(canvas) {
      this.canvas = canvas; const r = this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      r.outputEncoding = T.sRGBEncoding; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(42, 1, .1, 400); this.crew = new Crew(this.scene, 190);
      this.hemi = new T.HemisphereLight(0xffffff, 0xb9a58c, .72); this.sun = new T.DirectionalLight(0xfff1d8, .95); const L = this.sun; L.position.set(9, 22, 12); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); const c = L.shadow.camera; c.left = -22; c.right = 22; c.top = 24; c.bottom = -24; c.near = 2; c.far = 60; L.shadow.bias = -.0006; L.shadow.normalBias = .03;
      this.scene.add(this.hemi, L, L.target); this.look = { x: 0, y: .8, z: 0, yaw: .5, pitch: .62, dist: 30 }; this.cur = { ...this.look }; this.shake = 0;
      this.bits = []; this.puffs = []; this.rings = []; this.shotPools = {}; this.propPools = {};
      const quad = new T.PlaneGeometry(1, 1.35).toNonIndexed(); quad.setAttribute('color', new T.Float32BufferAttribute(new Array(18).fill(1), 3));
      const bm = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }); this.bitMesh = this.inst(quad, bm, 420); this.puffMesh = this.inst(M.merge([['low', 0xffffff]]), mat, 160);
      const zg = new T.CircleGeometry(1, 28); zg.rotateX(-Math.PI / 2); this.zoneMesh = [0x8fd0ff, 0x8abf4a, 0xffb347].map(c => { const m = new T.InstancedMesh(zg, new T.MeshBasicMaterial({ color: c, transparent: true, opacity: .55, depthWrite: false }), 24); m.frustumCulled = false; m.count = 0; this.scene.add(m); return m; });
      this.dome = this.inst(new T.IcosahedronGeometry(1, 2), new T.MeshBasicMaterial({ color: 0xc6f135, transparent: true, opacity: .26, depthWrite: false, wireframe: false }), 4);
      this.ringMeshes = Array.from({ length: 8 }, () => { const g = new T.RingGeometry(.86, 1, 40); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.visible = false; this.scene.add(m); return m; }); this.ringI = 0;
      this.sel = new T.Mesh(new T.RingGeometry(.5, .62, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: .95, depthTest: false })); this.sel.visible = false; this.scene.add(this.sel);
      this.ghost = new T.Mesh(this.sel.geometry, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, depthTest: false })); this.ghost.visible = false; this.scene.add(this.ghost);
      this.resize();
    }
    extra(k, n) { return this.shotPools[k] || (this.shotPools[k] = new Pool(this.scene, geo('SHOTS', k), n)); }
    inst(g, m, n) { const q = new T.InstancedMesh(g, m, n); q.frustumCulled = false; q.count = 0; q.setColorAt(0, _c.setHex(0xffffff)); this.scene.add(q); return q; }
    resize() { const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.r.setPixelRatio(this.dpr); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < .8 ? 52 : 42; this.cam.updateProjectionMatrix(); }

    // Colour the floor by who hires where.
    split(n = 2, round = 0) {
      const m = DATA.MAPS[this.mapId], G = this.half; if (G.key === n + ':' + round) return; G.key = n + ':' + round; for (const c of G.children) { c.geometry.dispose(); c.material.dispose(); } G.clear();
      for (let t = 0; t < n; t++) { const q = DATA.zone(n, t, round), w = q.sx ? m.w / 2 - 1 : m.w, h = new T.Mesh(new T.PlaneGeometry(w, m.d / 2 - 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: TEAM[t], transparent: true, opacity: .2, depthWrite: false })); h.position.set(q.sx * (m.w / 4 + .5), .012, q.sz * (m.d / 4 + .5)); G.add(h); }
    }
    setMap(id) {
      if (this.room) { this.scene.remove(this.room); this.room.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); if (o.material !== mat) o.material.dispose(); } }); }
      const m = DATA.MAPS[id], R = this.room = new T.Group(); this.mapId = id; this.scene.add(R);
      const sky = { openplan: 0xf3c98b, boardroom: 0x8fb6c9, rooftop: 0x8ccbe8, party: 0x24325c, serverroom: 0x0f1a22 }[id]; this.scene.background = new T.Color(sky); this.scene.fog = m.walls ? null : new T.Fog(sky, 60, 190);
      this.hemi.intensity = id === 'party' ? .66 : .72; this.sun.color.setHex(id === 'party' ? 0xffd9a8 : 0xfff1d8);
      const floor = { openplan: ['#c9b48f', '#c2ac86'], boardroom: ['#5c7d86', '#567680'], rooftop: ['#a9a59c', '#a29e95'], party: ['#b98a5e', '#b18256'], serverroom: ['#46606b', '#3d5560'] }[id];
      const wood = id === 'party', ft = tex(256, 256, (g) => { g.fillStyle = floor[0]; g.fillRect(0, 0, 256, 256); g.fillStyle = floor[1]; if (wood) { for (let i = 0; i < 8; i += 2) g.fillRect(i * 32, 0, 32, 256); g.fillStyle = 'rgba(60,30,10,.25)'; for (let i = 0; i < 8; i++) { g.fillRect(i * 32, 0, 2, 256); g.fillRect(i * 32, (i * 83) % 256, 32, 2); } } else { g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128); for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.06)'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } } }, [m.w / 4, m.d / 4]);
      const lm = (o) => new T.MeshLambertMaterial(o), fl = new T.Mesh(new T.PlaneGeometry(m.w, m.d).rotateX(-Math.PI / 2), lm({ map: ft })); fl.receiveShadow = true; R.add(fl);
      // team halves and the line between them, shown while hiring
      this.half = new T.Group(); R.add(this.half);
      this.split();
      if (m.walls) this.walls(R, m, id); else this.roof(R, m, lm);
      for (const b of m.boxes) { const q = new T.Mesh(M.merge(M.BOXES[b.k](b)), mat); q.position.set(b.x, 0, b.z); q.castShadow = true; q.receiveShadow = true; R.add(q); }
      this.bits.length = this.puffs.length = 0;
    }
    walls(R, m, id) {
      const H = 5.4, night = id === 'party', wall = { openplan: '#f7ead2', boardroom: '#7a4f35', party: '#8f3038', serverroom: '#1d3038' }[id];
      const paint = (g, w, h, seed) => {
        g.fillStyle = wall; g.fillRect(0, 0, w, h); if (id === 'boardroom') { g.fillStyle = 'rgba(0,0,0,.13)'; for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 3, h); }
        if (id === 'serverroom') { // wall to wall racks
          for (let i = 0; i < 16; i++) { const x = i * w / 16 + 5, W = w / 16 - 10; g.fillStyle = '#10191f'; g.fillRect(x, h * .14, W, h * .8); for (let q = 0; q < 12; q++) { const y = h * .17 + q * h * .062; g.fillStyle = '#2a3b45'; g.fillRect(x + 5, y, W - 10, h * .046); for (let l = 0; l < 6; l++) { const c = (i * 7 + q * 5 + l * 3 + seed) % 7; g.fillStyle = c < 3 ? '#c6f135' : c < 4 ? '#ff8a1f' : c < 5 ? '#23c6d9' : '#40555f'; g.fillRect(x + 11 + l * 8, y + 4, 5, 4); } } }
          g.fillStyle = '#c6f135'; g.fillRect(0, h * .07, w, 4); return;
        }
        const n = 6, pw = w / n; for (let i = 0; i < n; i++) {
          const x = i * pw + pw * .1, W = pw * .8, y = h * .16, Hh = h * .52; const sk = g.createLinearGradient(0, y, 0, y + Hh); sk.addColorStop(0, night ? '#0f1a3d' : '#78bfe6'); sk.addColorStop(1, night ? '#3b3f7a' : '#d8f0f7'); g.fillStyle = sk; g.fillRect(x, y, W, Hh);
          for (let b = 0; b < 5; b++) { const bh = Hh * (.25 + ((seed * 7 + i * 3 + b * 5) % 9) / 16), bw = W / 5, bx = x + b * bw; g.fillStyle = night ? ['#1a2350', '#222c60'][b % 2] : ['#8fb4c8', '#a5c5d4'][b % 2]; g.fillRect(bx, y + Hh - bh, bw, bh); g.fillStyle = night ? '#ffd98a' : '#dff0f6'; for (let q = 0; q < 8; q++) if ((q * 5 + b + i) % 3 && 6 + (q >> 1) * 16 < bh - 8) g.fillRect(bx + 4 + (q % 2) * bw * .45, y + Hh - bh + 6 + (q >> 1) * 16, bw * .22, 6); }
          g.fillStyle = id === 'boardroom' ? '#4a2c1c' : '#ffffff'; g.fillRect(x - 5, y - 5, W + 10, 6); g.fillRect(x - 5, y + Hh, W + 10, 8); g.fillRect(x - 5, y, 6, Hh); g.fillRect(x + W - 1, y, 6, Hh); g.fillRect(x + W / 2 - 2, y, 4, Hh);
        }
        g.fillStyle = id === 'boardroom' ? '#4a2c1c' : id === 'party' ? '#5e1c24' : '#d9c7a4'; g.fillRect(0, h - 16, w, 16);
        if (id === 'party') for (let i = 0; i < 60; i++) { g.fillStyle = ['#ffd84d', '#7fe0a0', '#ff8a7a', '#8fd0ff'][i % 4]; g.beginPath(); g.arc(i * w / 60 + 6, 14 + Math.sin(i * .52) * 9, 5, 0, 7); g.fill(); }
      };
      for (const [w, x, z, ry, sd] of [[m.w, 0, -m.d / 2, 0, 1], [m.w, 0, m.d / 2, Math.PI, 2], [m.d, -m.w / 2, 0, Math.PI / 2, 3], [m.d, m.w / 2, 0, -Math.PI / 2, 4]]) { const q = new T.Mesh(new T.PlaneGeometry(w, H), new T.MeshBasicMaterial({ map: tex(1536, 256, (g, a, b) => paint(g, a, b, sd)) })); q.position.set(x, H / 2, z); q.rotation.y = ry; R.add(q); }
      const slab = new T.Mesh(new T.BoxGeometry(m.w + .5, 1.2, m.d + .5), new T.MeshLambertMaterial({ color: id === 'party' ? 0x141d3a : 0x7a5a3a })); slab.position.y = -.62; R.add(slab);
    }
    roof(R, m, lm) {
      const wt = tex(256, 512, g => { g.fillStyle = '#c98f62'; g.fillRect(0, 0, 256, 512); for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x * 7 + y * 3) % 5 ? '#4b7f9c' : '#ffe2a0'; g.fillRect(x * 32 + 6, y * 32 + 6, 20, 20); } }, [3, 2]);
      const tower = new T.Mesh(new T.BoxGeometry(m.w, 60, m.d), lm({ map: wt })); tower.position.y = -30.02; R.add(tower);
      const pad = new T.Mesh(new T.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ transparent: true, map: tex(256, 256, g => { g.strokeStyle = '#fff'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.fillRect(82, 66, 20, 124); g.fillRect(154, 66, 20, 124); g.fillRect(82, 118, 92, 20); }) })); pad.position.y = .02; pad.receiveShadow = true; R.add(pad);
      const edge = []; for (const [w, d, x, z] of [[m.w, .3, 0, m.d / 2 - .15], [m.w, .3, 0, -m.d / 2 + .15], [.3, m.d, m.w / 2 - .15, 0], [.3, m.d, -m.w / 2 + .15, 0]]) edge.push(['box', 0xffc93c, [x, .03, z], , [w, .06, d]]); R.add(new T.Mesh(M.merge(edge), mat));
      const city = []; for (let i = 0; i < 46; i++) { const a = i * 2.399, r = 34 + (i * 37 % 60), h = 14 + (i * 53 % 34); city.push(['box', [0x86b3c9, 0x9cc3d3, 0xe0a87a, 0x78a3bd][i % 4], [Math.sin(a) * r, -44 + h / 2 + (i % 5) * 3, Math.cos(a) * r], [0, i, 0], [9 + i % 6, h, 9 + i % 5]]); } R.add(new T.Mesh(M.merge(city), mat));
    }

    // ---- effects
    burst(p, n, cols, sp = 4, size = .16, up = 3) { for (let i = 0; i < n; i++) { if (this.bits.length > 410) this.bits.shift(); const a = Math.random() * 6.28, v = Math.random() * sp; this.bits.push({ x: p[0], y: p[1], z: p[2], vx: Math.cos(a) * v, vy: Math.random() * up + 1, vz: Math.sin(a) * v, r: Math.random() * 6, r2: Math.random() * 6, w: Math.random() * 8 - 4, s: size * (.6 + Math.random() * .8), c: new T.Color(cols[i % cols.length]), t: 1.6 + Math.random() * 1.6 }); } }
    puff(p, n, col = 0xffffff, s = .5, sp = 2) { for (let i = 0; i < n; i++) { if (this.puffs.length > 155) this.puffs.shift(); const a = Math.random() * 6.28; this.puffs.push({ x: p[0], y: p[1], z: p[2], vx: Math.cos(a) * sp * Math.random(), vy: Math.random() * sp * .7, vz: Math.sin(a) * sp * Math.random(), s: s * (.5 + Math.random() * .7), t: .55 + Math.random() * .3, t0: .8, c: new T.Color(col) }); } }
    ring(p, r, col) { const m = this.ringMeshes[this.ringI++ % 8]; m.position.set(p[0], .08, p[2]); m.userData = { t: 0, r }; m.material.color.setHex(col); m.visible = true; }
    kick(a) { this.shake = Math.min(.5, this.shake + a); }

    frame(sim, al, dt) {
      const { crew } = this, f1 = V();
      for (const u of sim.units) if (u.x[7] > -29) crew.draw(u, al); crew.flush();
      const q = _q, p = V(), one = V();
      for (const s of sim.shots) {
        const P = this.shotPools[s.k] || (this.shotPools[s.k] = new Pool(this.scene, geo('SHOTS', s.k), 90)); p.set(s.o[0] + (s.x[0] - s.o[0]) * al, s.o[1] + (s.x[1] - s.o[1]) * al, s.o[2] + (s.x[2] - s.o[2]) * al);
        const yaw = Math.atan2(s.v[0], s.v[2]), sp = s.spin + (4 - s.life) * 11; if (['pinkslip', 'letter', 'cash', 'swatch'].includes(s.k)) q.setFromEuler(new T.Euler(0, s.k === 'swatch' ? sp * 2 : yaw, Math.sin(sp) * .3, 'YXZ')); else q.setFromEuler(new T.Euler(sp, yaw, 0, 'YXZ'));
        const k = s.fuse && s.fuse < .5 ? 1.4 + Math.sin(s.fuse * 50) * .25 : s.k === 'chair' ? 1.15 : 1.2; P.put(_m.compose(p, q, one.set(k, k, k)));
      }
      this.dome.count = 0;
      for (const u of sim.units) {
        if (u.r && u.alive && u.atk !== 2 && !(u.down > 0)) { const s = Math.sin(u.yaw), c = Math.cos(u.yaw); p.set(u.x[6] + (s * .62 - c * .12) * u.s, .24 + Math.abs(Math.sin(u.phase)) * .05, u.x[8] + (c * .62 + s * .12) * u.s); q.setFromEuler(new T.Euler(u.phase * .8, u.yaw, 0, 'YXZ')); this.extra('football', 6).put(_m.compose(p, q, one.set(1.2, 1.2, 1.2))); } // dribbling
        if (u.canoe > 0 && u.alive) { p.set(u.x[6], .3, u.x[8]); q.setFromEuler(new T.Euler(0, u.yaw, Math.sin(sim.t * 14) * .1, 'YXZ')); this.extra('canoe', 4).put(_m.compose(p, q, one.set(1.15, 1.15, 1.15))); }
        if (u.tractor > 0 && u.alive) { p.set(u.x[6], Math.abs(Math.sin(sim.t * 22)) * .05, u.x[8]); q.setFromEuler(new T.Euler(0, u.yaw, 0)); this.extra('tractor', 4).put(_m.compose(p, q, one.set(1, 1, 1))); }
        if (u.shield > 0 && u.alive && this.dome.count < 4) { p.set(u.x[6], u.x[7] + .3 * u.s, u.x[8]); const k = 1.55 * u.s * (1 + Math.sin(sim.t * 9) * .02); this.dome.setMatrixAt(this.dome.count++, _m.compose(p, q.identity(), one.set(k, k, k))); this.dome.instanceMatrix.needsUpdate = true; }
        if (u.fly > 0) this.puff([u.x[6] + (Math.random() - .5), u.x[7], u.x[8] + (Math.random() - .5)], 1, 0xdfeef2, .4, 1.5);
      }
      for (const d of sim.drones) { p.set(d.o[0] + (d.x[0] - d.o[0]) * al, d.o[1] + (d.x[1] - d.o[1]) * al, d.o[2] + (d.x[2] - d.o[2]) * al); q.setFromEuler(new T.Euler(0, d.a * 2, d.owner.alive ? Math.sin(d.a * 5) * .15 : .5)); this.extra(d.k || 'drone', 12).put(_m.compose(p, q, one.set(1.2, 1.2, 1.2))); }
      for (const k in this.shotPools) this.shotPools[k].flush();
      for (const o of sim.props) { if (o.x[1] < -29) continue; const P = this.propPools[o.k] || (this.propPools[o.k] = new Pool(this.scene, geo('PROPS', o.k), 30)); p.set(o.o[0] + (o.x[0] - o.o[0]) * al, o.o[1] + (o.x[1] - o.o[1]) * al, o.o[2] + (o.x[2] - o.o[2]) * al); q.set(...o.q).multiply(new T.Quaternion().setFromAxisAngle(f1.set(0, 1, 0), o.yaw)); P.put(_m.compose(p, q, one.set(1, 1, 1))); }
      for (const k in this.propPools) this.propPools[k].flush();
      for (const k of ['camp']) if (this.shotPools[k]) this.shotPools[k].n = 0;
      const zc = [0, 0, 0]; for (const z of sim.zones) { const i = z.k === 'bugs' ? 1 : z.k === 'camp' ? 2 : 0; if (zc[i] >= 24) continue; const g = z.r * Math.min(1, z.t * 2); this.zoneMesh[i].setMatrixAt(zc[i]++, _m.makeScale(g, 1, g).setPosition(z.x, .025 + zc[i] * .001, z.z)); if (i === 2) { const g2 = Math.min(1, z.t * 2) * 1.25; this.extra('camp', 4).put(_m.makeScale(g2, g2, g2).setPosition(z.x, 0, z.z)); if (Math.random() < .5 * dt * 60) this.puff([z.x, 1.1, z.z], 1, 0xd8d2c6, .3, .8); }
        if (i === 1 && Math.random() < .4 * dt * 60) { const a = Math.random() * 6.28, r = Math.random() * z.r; this.burst([z.x + Math.cos(a) * r, .1, z.z + Math.sin(a) * r], 1, [0x2c3b16, 0x4d8a2a], 1.5, .07, 2); } } if (this.shotPools.camp) this.shotPools.camp.flush(); this.zoneMesh.forEach((m, i) => { m.count = zc[i]; m.instanceMatrix.needsUpdate = true; });

      let n = 0; const e = new T.Euler(); this.bits = this.bits.filter(b => { b.t -= dt; b.vy -= 7 * dt; const dr = 1 - 1.8 * dt; b.vx *= dr; b.vz *= dr; if (b.vy < -1.6) b.vy = -1.6; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y > .04 || sim.floorAt(b.x, b.z) < 0) { b.r += b.w * dt; b.r2 += b.w * .7 * dt; } else { b.y = .04; b.vx = b.vz = 0; b.r = Math.PI / 2; b.r2 = 0; } return b.t > 0; });
      for (const b of this.bits) { const s = b.s * Math.min(1, b.t * 2); this.bitMesh.setMatrixAt(n, _m.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e.set(b.r, b.r2, 0)), one.set(s, s, s))); this.bitMesh.setColorAt(n++, b.c); } this.bitMesh.count = n; this.bitMesh.instanceMatrix.needsUpdate = this.bitMesh.instanceColor.needsUpdate = true;
      n = 0; this.puffs = this.puffs.filter(b => { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; return b.t > 0; }); q.identity(); for (const b of this.puffs) { const s = b.s * Math.min(1, b.t * 3); this.puffMesh.setMatrixAt(n, _m.compose(p.set(b.x, b.y, b.z), q, one.set(s, s, s))); this.puffMesh.setColorAt(n++, b.c); } this.puffMesh.count = n; this.puffMesh.instanceMatrix.needsUpdate = this.puffMesh.instanceColor.needsUpdate = true;
      for (const m of this.ringMeshes) if (m.visible) { const u = m.userData; u.t += dt * 2.6; const s = u.r * Math.min(1, u.t); m.scale.set(s, 1, s); m.material.opacity = 1 - u.t; if (u.t >= 1) m.visible = false; }
      this.aim(dt); this.r.render(this.scene, this.cam);
    }
    aim(dt) {
      const c = this.cur, l = this.look, k = 1 - Math.exp(-dt * 9); for (const i of ['x', 'y', 'z', 'pitch', 'dist']) c[i] += (l[i] - c[i]) * k; let d = l.yaw - c.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); c.yaw += d * k;
      this.shake *= Math.exp(-dt * 7); const j = this.shake, cp = Math.cos(c.pitch), a = this.cam; a.position.set(c.x + Math.sin(c.yaw) * cp * c.dist + (Math.random() - .5) * j, c.y + Math.sin(c.pitch) * c.dist + (Math.random() - .5) * j, c.z + Math.cos(c.yaw) * cp * c.dist);
      if (a.position.y < .3 && DATA.MAPS[this.mapId].walls) a.position.y = .3; a.lookAt(c.x, c.y, c.z); a.updateMatrixWorld();
    }
    ray(px, py) { const b = this.canvas.getBoundingClientRect(); const r = new T.Raycaster(); r.setFromCamera({ x: (px - b.left) / b.width * 2 - 1, y: -((py - b.top) / b.height * 2 - 1) }, this.cam); return r.ray; }
    ground(px, py) { const r = this.ray(px, py), t = -r.origin.y / r.direction.y; return t > 0 && t < 300 ? [r.origin.x + r.direction.x * t, r.origin.z + r.direction.z * t] : null; }
    pick(px, py, units) { const r = this.ray(px, py); let best = null, bd = 1e9; const c = V(); for (const u of units) { if (u.x[7] < -5) continue; c.set(u.x[3], u.x[4] - .25 * u.s, u.x[5]); const d = r.distanceToPoint(c); if (d < .62 * u.s) { const q = c.distanceTo(r.origin); if (q < bd) { bd = q; best = u; } } } return best; }
    screen(x, y, z) { const v = V().set(x, y, z).project(this.cam); if (v.z > 1) return null; return [(v.x * .5 + .5) * this.canvas.clientWidth, (-v.y * .5 + .5) * this.canvas.clientHeight]; }

    // Hiring-card portraits, rendered once with the same renderer and models.
    portraits(size = 168) {
      const r = this.r, sc = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .1, 30), crew = new Crew(sc, 2), out = {}, L = new T.DirectionalLight(0xfff1d8, .95); L.position.set(2, 4, 5); sc.add(new T.HemisphereLight(0xffffff, 0xb9a58c, .8), L);
      const rt = new T.WebGLRenderTarget(size, size, { encoding: T.sRGBEncoding, samples: 4 }), buf = new Uint8Array(size * size * 4), cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d');
      r.setClearColor(0, 0);
      for (const U of DATA.UNITS) {
        const s = new Sim('party', U.i * 13 + 3); s.props = []; const u = s.add(U.id, U.id === 'craig' ? 1 : 0, 9, 9); const big = U.w === 'desk' || U.w === 'chair'; u.yaw = big ? -.75 : .38; s.pose(u, 9, 9); for (let i = 0; i < 50; i++) s.step(); u.o.set(u.x); crew.draw(u, 1); crew.flush();
        const k = u.s; cam.position.set(9, 1.42 * k, 9 + (big ? 5.6 : 4.3) * k); cam.lookAt(9.02, (big ? 1.12 : 1.26) * k, 9); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, size, size, buf);
        const im = g.createImageData(size, size); for (let y = 0; y < size; y++) im.data.set(buf.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); g.putImageData(im, 0, 0); out[U.id] = cv.toDataURL();
      }
      r.setRenderTarget(null); rt.dispose(); return out;
    }
  }
  window.View = View; window.TEAM_HEX = TEAM;
})();
