// Hostile Takeover: screens, touch and mouse input, army building, camera, and the game loop.
(function () {
  const $ = id => document.getElementById(id), { UNITS, DEPTS, MAPS, LEVELS, FEED, byId } = DATA, body = document.body;
  const num = n => n.toLocaleString('en-US');
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, money = n => '$' + n.toLocaleString('en-US'), MAXU = 130;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ht-' + k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ht-' + k, JSON.stringify(v)); } catch (e) { } } };
  let view; try { view = new View($('view')); } catch (e) { $('loading').textContent = 'This game needs WebGL, and this browser did not provide it.'; throw e; }

  const S = { size: 2, stake: 0, room: null, drove: false, turn: null, turned: null, asked: false, doubled: '', hold: false, filed: false, ff: null, screen: 'title', mode: 'demo', side: 0, clash: null, vs: null, seed: 0, level: 0, map: 'openplan', army: [], undo: [], pick: 'intern', dept: 'bullpen', erase: false, squad: false, speed: 1, paused: false, slow: false, sel: null, drive: false, done: [], open: 0, lost: {} };
  const MENU = new Set(['title', 'levels', 'versus', 'records', 'cup']); // the office carries on quietly behind these
  let sim, acc = 0, demoT = 0, overT = 0, endShown = false, pics = {};
  // ---- campaign progress: the levels won (by id), how far the campaign is open, and which hires have been introduced
  const lvl = id => LEVELS.findIndex(L => L.id === id), top = () => LEVELS.length - 1;
  S.done = store.get('won', null) || store.get('done', []).map(i => DATA.OLD_LEVELS[i]).filter(Boolean);
  const unlock = i => { S.open = Math.min(top(), Math.max(S.open, i)); store.set('open', S.open); };
  S.open = store.get('open', 0); unlock(Math.max(0, ...S.done.map(id => lvl(id) + 1)));
  const hired = u => u.id === 'craig' ? S.done.includes('craig') : LEVELS.some((L, i) => i <= S.open && L.hire === u.id);
  const enemyArmy = L => { const out = []; for (const [id, x, z, n, sp] of L.foe) { const per = 8, rows = Math.ceil(n / per); for (let i = 0; i < n; i++) { const r = Math.floor(i / per), c = r === rows - 1 ? n - r * per : per; out.push([id, 1, x + ((i % per) - (c - 1) / 2) * sp, z - r * 1.7]); } } return out; };

  const on = (id, f) => $(id).addEventListener('click', () => { SFX.unlock(); SFX.play('tap'); f(); });

  // ---- screens
  function go(s) { S.screen = s; Versus.fast = s === 'battle' && !!S.clash; body.dataset.screen = s; if (s === 'setup') requestAnimationFrame(() => body.style.setProperty('--hire', $('hire').offsetHeight + 'px')); }
  function build(running) {
    if (view.mapId !== S.map) view.setMap(S.map); S.seed = running && S.clash ? S.clash.seed : (Math.random() * 1e9) | 0; sim = new Sim(S.map, S.seed, seats()); view.split(seats(), S.vs ? S.vs.round : 0); if (running && S.clash) sim.deals = S.clash.mergers; if (S.mode === 'campaign') sim.win = LEVELS[S.level].win || null;
    const all = running && S.clash ? S.clash.armies.flat() : S.mode === 'campaign' ? S.army.concat(enemyArmy(LEVELS[S.level])) : S.army; S.cast = all; for (const a of all) { const u = sim.add(...a); u.src = a; }
    view.half.visible = !running && S.mode !== 'demo'; S.sel = null; release(); if (running && S.clash) S.rec = new Recorder(sim); if (running) sim.start(); acc = 0; $('team0').textContent = S.vs ? S.vs.names[0] : 'Synergy Inc.'; $('score').classList.toggle('many', seats() > 2); if (seats() > 2) $('many').innerHTML = S.vs.names.map((n, t) => `<div class="c${t}"><b></b><span></span><i></i></div>`).join(''), [...$('many').children].forEach((c, t) => { c.children[1].textContent = S.vs.names[t]; });
    $('b-merge').style.display = S.clash && S.mode === 'versus' ? '' : 'none'; $('team1').textContent = S.vs ? S.vs.names[1] : S.mode === 'campaign' && LEVELS[S.level].boss ? 'Craig' : 'Disrupt LLC'; $('b-edit').style.display = S.clash && S.mode !== 'replay' ? 'none' : ''; $('b-edit').textContent = S.mode === 'replay' ? 'Back to the bracket' : 'Back to hiring'; $('r-edit').style.display = $('r-again').style.display = S.clash ? 'none' : ''; $('r-review').style.display = S.clash ? '' : 'none'; bubbles.forEach(b => b.t = 0);
  }
  function home() { Versus.leave(); S.clash = S.vs = null; body.classList.remove('locked'); if (location.hash) history.replaceState(null, '', location.pathname); S.mode = 'demo'; go('title'); demo(); }
  function demo() { S.map = pickOne(['openplan', 'party', 'boardroom']); S.army = randomArmy(3200, 0).concat(randomArmy(3200, 1)); S.clash = null; build(true); demoT = 0; Object.assign(view.look, { x: 0, y: 0, z: 0, dist: innerWidth < innerHeight ? 21 : 19, pitch: .42 }); }
  function levels() {
    S.mode = 'demo'; go('levels'); const n = LEVELS.filter((L, i) => L.hire && i <= S.open).length, all = LEVELS.filter(L => L.hire).length; $('levelnote').textContent = n < all ? `${n} of ${all} hires unlocked. Win a level to meet the next one.` : 'Everybody is hired. Now use them.';
    $('levellist').innerHTML = LEVELS.map((L, i) => { const shut = i > S.open, u = byId[L.hire || 'craig']; return `<li><button data-l="${i}" class="${L.boss ? 'boss' : ''}${shut ? ' shut' : ''}${i === S.open && !S.done.includes(L.id) ? ' now' : ''}"${shut ? ' disabled' : ''}>${pics[u.id] ? `<img alt="" src="${pics[u.id]}">` : '<u></u>'}<b>${i + 1}. ${L.name}</b><i>${shut ? 'Locked' : S.done.includes(L.id) ? 'Won' : money(L.budget)}</i><span>${shut ? (L.hire ? `Somebody new from ${u.d.id === 'legend' ? 'the legends' : u.d.name}.` : 'The final boss.') : L.hire ? `<strong>${u.name}.</strong> ${L.brief}` : L.brief}</span></button></li>`; }).join('');
    const now = $('levellist').querySelector('.now'); if (now) now.scrollIntoView({ block: 'center' });
  }
  function setup(mode, i) {
    S.mode = mode; S.side = 0; S.clash = null; S.undo = []; S.erase = false; S.paused = false;
    if (mode === 'campaign') { S.level = i; S.map = LEVELS[i].map; const L = LEVELS[i], old = DATA.OLD_LEVELS.indexOf(L.id); S.army = (store.get('army-' + L.id, null) || (old < 0 ? [] : store.get('army' + old, []))).filter(a => byId[a[0]] && allowed(byId[a[0]])); if (L.hire) { S.pick = L.hire; S.dept = byId[L.hire].dept; } } else { const s = store.get('sandbox', null); if (s && MAPS[s.map]) { S.map = s.map; S.army = s.army.filter(a => byId[a[0]]); } else { S.map = 'openplan'; S.army = starter(); } }
    $('setup').className = mode; enterSetup(); if (mode === 'campaign') meet(LEVELS[i]);
  }
  // Introduce a new hire the first time their level is opened.
  function meet(L) {
    const u = byId[L.hire], met = store.get('met', []); if (!u || met.includes(u.id)) return; store.set('met', met.concat(u.id));
    $('meet-pic').src = pics[u.id] || ''; $('meet-dept').textContent = `New hire, ${u.d.name}`; $('meet-name').textContent = u.name; $('meet-desc').textContent = u.desc; $('meet-tip').textContent = L.tip; $('meet').className = 'on'; $('meet-go').focus(); SFX.play('go');
  }
  on('meet-go', () => { $('meet').className = ''; });
  const starter = () => [...[-4, -2, 0, 2, 4].flatMap(x => [['juniordev', 0, x, 6.5], ['social', 1, x, -6.5]]), ['senior', 0, -3, 10], ['senior', 0, 3, 10], ['designer', 1, -4, -10], ['designer', 1, 4, -10], ['influencer', 1, 0, -8.5], ['tenx', 0, 0, 8.5]];
  // Who hires where. Alone or against one friend it is half the room each; with three or four players, a corner each.
  const seats = () => S.vs ? S.vs.names.length : 2, zoneOf = t => DATA.zone(seats(), t, S.vs ? S.vs.round : 0);
  const ownerAt = (x, z) => { for (let t = 0; t < seats(); t++) if (DATA.inZone(zoneOf(t), x, z, 0)) return t; return -1; };
  function enterSetup() { go('setup'); build(false); cards(); refresh(); setupCam(); }
  function setupCam() { const q = zoneOf(S.side), f = q.sz, turn = f < 0 ? Math.PI : 0, x = q.sx * 6.5, p = innerWidth / innerHeight < .9; Object.assign(view.look, p ? { x, y: 0, z: 8.5 * f, yaw: turn, pitch: .98, dist: q.sx ? 33 : 37 } : { x, y: 0, z: 4 * f, yaw: .45 + turn, pitch: .72, dist: 33 }); }
  function battleCam() { S.auto = true; const f = zoneOf(S.side).sz < 0 ? Math.PI : 0; const p = innerWidth / innerHeight < .9; Object.assign(view.look, p ? { x: 0, y: 0, z: 1, yaw: .5 + f, pitch: .62, dist: 27 } : { x: 0, y: 0, z: 0, yaw: 1.1 + f, pitch: .45, dist: 24 }); }
  function fight() {
    if (S.mode === 'versus' && !S.clash) return lockIn(); if (S.mode === 'cup') return Cup.next();
    if (!S.clash && !S.army.some(a => a[1] === 0)) return toast('Hire somebody first'); if (S.mode === 'sandbox' && !S.army.some(a => a[1] === 1)) return toast('The red side is empty');
    save(); S.paused = S.slow = S.hold = S.drove = false; S.filed = S.mode === 'replay'; S.ff = null; filing = null; press('b-pause', 0); press('b-slow', 0); build(true); foresee(true); go('battle'); battleCam(); $('feed').innerHTML = ''; endShown = false; overT = 0; SFX.play('go');
    for (const t of [0, 1]) { const l = sim.units.filter(u => u.team === t); if (l.length) say(pickOne(l), true); }
  }

  // ---- the turning point. A second copy of the fight is played ahead in a worker, so the alert can go up at the very
  // moment that decides it, and it is the same moment the review shows and the server pays by. A merger, or somebody
  // taking control, changes the future: the first asks again, the second switches the alert off for that fight.
  let seer = null, asks = 0, dramaT = 0;
  function foresee(fresh) {
    if (fresh) S.turned = null; S.turn = null; dramaT = 0; $('turning').className = ''; const key = ++asks, two = [0, 1].map(t => S.cast.filter(a => a[1] === t));
    const o = { map: S.map, seed: S.seed, cast: S.cast, armies: S.clash ? S.clash.armies : two, deals: S.clash ? S.clash.mergers : [], win: sim.win };
    try { if (!seer) { seer = new Worker('whatif.js'); seer.onerror = () => { seer = null; }; seer.onmessage = e => { if (e.data.key === asks) S.turn = e.data.turn; }; } seer.postMessage({ key, outlook: o }); } catch (e) { }
  }
  // Is the pot riding on this round, and what is it worth if it is?
  const prize = (share, v = S.vs) => { if (!v || !v.pot || !(v.prize || v.wins.some(n => n + 1 >= DATA.VERSUS.wins[v.names.length]) && S.mode === 'versus')) return ''; const b = DATA.bonus(share); return b > 1 ? `Win it all here and the pot ${b === 2 ? 'doubles' : 'grows by 25%'} to ${num(Math.round(v.pot * b))}.` : 'Too late to grow the pot.'; };
  function turning() {
    const T = S.turn; if (!T || S.drove || S.screen !== 'battle' || S.ff !== null || sim.over || sim.t < Math.min(T.t, T.end - .4)) return; S.turn = null; const id = T.t + ':' + T.share; if (S.turned === id) return;
    $('turning').innerHTML = `<b>${S.turned === null ? 'Turning point' : 'It turned again'}</b><span>${Math.round(T.share * 100)}% of the way in. ${prize(T.share)}</span>`; S.turned = id; $('turning').className = 'on'; dramaT = 2.7; SFX.play('turn'); if (navigator.vibrate) try { navigator.vibrate([60, 40, 120]); } catch (e) { }
  }

  // ---- armies
  const budget = () => S.mode === 'versus' ? S.vs.budget : S.mode === 'cup' ? S.room.budget : LEVELS[S.level].budget;
  const allowed = u => u.helper ? false : S.mode === 'campaign' ? hired(u) : !u.secret || S.mode === 'sandbox';
  const cost = t => S.army.reduce((n, a) => n + (a[1] === t ? byId[a[0]].cost : 0), 0);
  function save() { if (S.mode === 'campaign') store.set('army-' + LEVELS[S.level].id, S.army); else if (S.mode === 'versus') store.set('vs', S.army); else if (S.mode === 'sandbox') store.set('sandbox', { map: S.map, army: S.army }); }
  const canStand = (x, z, s) => { const m = MAPS[S.map]; if (Math.abs(x) > m.w / 2 - .5 * s || Math.abs(z) > m.d / 2 - .5 * s || Math.abs(z) < 1.2 || seats() > 2 && Math.abs(x) < 1.2) return false; return !m.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + .3 * s && Math.abs(z - b.z) < b.d / 2 + .3 * s) && !sim.units.some(u => Math.hypot(u.home[0] - x, u.home[1] - z) < .36 * (u.s + s)); };
  function hire(x, z, quiet) {
    const U = byId[S.pick], t = ownerAt(x, z); if (t < 0 || S.mode !== 'sandbox' && t !== S.side) { if (!quiet) { toast(t < 0 ? 'Nobody rents that corner' : seats() > 2 ? `That is ${S.vs.names[t]}'s corner` : 'That side is theirs'); SFX.play('no'); } return false; }
    const spots = S.squad ? [[0, 0], [-1, 0], [1, 0], [-.5, 1], [.5, 1]].map(([a, b]) => [x + a * 1.15 * U.scale, z + b * 1.15 * U.scale * zoneOf(t).sz]) : [[x, z]]; let ok = 0, why = '';
    const before = S.army.slice();
    for (const [a, b] of spots) {
      if (S.army.length >= (S.mode === 'versus' || S.mode === 'cup' ? DATA.VERSUS.max[seats()] : MAXU)) { why = 'The office is full'; break; } if (S.mode !== 'sandbox' && cost(S.side) + U.cost > budget()) { why = 'Not in the budget'; break; }
      if (ownerAt(a, b) !== t || !canStand(a, b, U.scale)) continue; const row = [U.id, t, +a.toFixed(2), +b.toFixed(2)]; S.army.push(row); const u = sim.add(...row); u.src = row; view.puff([a, .3, b], 4, 0xffffff, .3, 1.2); ok++;
    }
    if (ok) { S.undo.push(before); SFX.play('place'); if (Math.random() < .25) say(sim.units[sim.units.length - 1]); refresh(); } else if (why && !quiet) { toast(why); SFX.play('no'); } return ok > 0;
  }
  function fireUnit(u) { if (S.mode !== 'sandbox' && u.team !== S.side) return; const i = S.army.indexOf(u.src); if (i < 0) return; S.undo.push(S.army.slice()); S.army.splice(i, 1); sim.units.splice(sim.units.indexOf(u), 1); view.puff([u.x[3], 1, u.x[5]], 8, 0xffffff, .45, 2); SFX.play('erase'); refresh(); }
  function randomArmy(budget, team) {
    const out = [], m = MAPS[S.map], q = S.mode === 'versus' ? zoneOf(team) : { sx: 0, sz: team ? -1 : 1 }, pool = UNITS.filter(u => (S.mode === 'campaign' ? hired(u) : !u.secret) && u.cost <= budget * .45).sort(() => Math.random() - .5).slice(0, 5); let left = budget, n = 0, guard = 0;
    while (guard++ < 300 && n < 26) { const U = pickOne(pool); if (U.cost > left) { if (!pool.some(p => p.cost <= left)) break; continue; } const sh = !!U.shot; for (let k = 0; k < 12; k++) { const x = q.sx ? q.sx * (1.6 + Math.random() * (m.w / 2 - 2.6)) : (Math.random() - .5) * (m.w - 6), z = q.sz * (sh ? 8.5 + Math.random() * 4 : 4.5 + Math.random() * 4); if (out.some(o => Math.hypot(o[2] - x, o[3] - z) < .8 * U.scale + .3) || m.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + .6 && Math.abs(z - b.z) < b.d / 2 + .6)) continue; out.push([U.id, team, +x.toFixed(2), +z.toFixed(2)]); left -= U.cost; n++; break; } }
    return out;
  }

  // ---- hiring panel
  function cards() {
    if (!allowed(byId[S.pick]) || byId[S.pick].dept !== S.dept) { if (!UNITS.some(u => u.dept === S.dept && allowed(u))) S.dept = 'bullpen'; S.pick = UNITS.find(u => u.dept === S.dept && allowed(u)).id; }
    $('tabs').innerHTML = DEPTS.filter(d => UNITS.some(u => u.dept === d.id && allowed(u))).map(d => `<button data-d="${d.id}" aria-pressed="${d.id === S.dept}">${d.name}</button>`).join(''); { const t = $('tabs').querySelector('[aria-pressed=true]'); if (t) $('tabs').scrollLeft = t.offsetLeft - $('tabs').offsetLeft - 40; }
    $('cards').innerHTML = UNITS.filter(u => u.dept === S.dept && allowed(u)).map(u => `<button data-u="${u.id}" aria-pressed="${u.id === S.pick}">${pics[u.id] ? `<img alt="" src="${pics[u.id]}">` : '<i class="ph"></i>'}<span>${u.name}</span><b>${money(u.cost)}</b></button>`).join(''); info();
  }
  function info() { const u = byId[S.pick]; $('unitinfo').innerHTML = `<span><b>${u.name}.</b> ${u.desc}</span>`; }
  function press(id, v) { $(id).setAttribute('aria-pressed', !!v); }
  function refresh() {
    const v = S.mode === 'versus', k = S.mode === 'cup' && S.room, c = v || k || S.mode === 'campaign', L = LEVELS[S.level]; $('b-start').textContent = v ? 'Ready' : k ? k.go : 'Start';
    if (c) { const left = budget() - cost(S.side); $('lname').textContent = v ? `Round ${S.vs.round + 1}: ${MAPS[S.map].name}` : k ? k.title : L.name; $('ltext').textContent = v ? vsLine() : k ? k.text : L.brief; $('money').textContent = money(left); $('moneynote').textContent = 'left to spend'; $('budget').className = left < 60 ? 'over' : ''; document.querySelectorAll('#cards button').forEach(b => b.classList.toggle('poor', byId[b.dataset.u].cost > left)); }
    else { $('lname').textContent = MAPS[S.map].name; $('ltext').textContent = 'Tap the blue half for your side, the red half for theirs.'; $('money').innerHTML = `<span style="color:var(--blue);font-size:inherit">${money(cost(0))}</span>`; $('moneynote').innerHTML = `<span style="color:#d02a18;font-weight:900;font-size:17px">${money(cost(1))}</span>`; $('budget').className = ''; }
    press('t-erase', S.erase); press('t-squad', S.squad); $('t-undo').disabled = !S.undo.length; $('t-clear').disabled = !S.army.length;
  }
  let toastT; function toast(t) { $('toast').textContent = t; $('toast').className = 'on'; clearTimeout(toastT); toastT = setTimeout(() => $('toast').className = '', 1500); }

  // ---- speech bubbles
  const bubbles = Array.from({ length: 6 }, () => { const e = document.createElement('div'); $('bubbles').append(e); return { e, t: 0, u: null }; });
  function say(u, force) { if (MENU.has(S.screen)) return; let b = bubbles.find(b => b.t <= 0); if (!b) return; if (!force && bubbles.some(b => b.t > 0 && b.u === u)) return; b.u = u; b.t = 1.7; b.e.textContent = pickOne(u.T.say); b.e.style.display = 'block'; b.w = b.e.offsetWidth / 2 + 6; SFX.play('yell', u.s > 1.4 ? .5 : 1); }
  function moveBubbles(dt) { for (const b of bubbles) { if (b.t > 0) { b.t -= dt; const p = b.t > 0 && view.screen(b.u.x[0], b.u.x[1] + .5 * b.u.s, b.u.x[2]); if (p) { b.e.style.display = 'block'; b.e.style.transform = `translate(${Math.max(b.w, Math.min(innerWidth - b.w, p[0]))}px,${Math.max(96, p[1])}px) translate(-50%,-100%) scale(${Math.min(1, (1.7 - b.t) * 8, b.t * 8)})`; continue; } } if (b.e.style.display !== 'none') b.e.style.display = 'none'; } }

  // ---- turning engine events into noise and paper
  const PAPERS = [0xffffff, 0xf6f3e8, 0xffe89a, 0xffc1da], at = u => [u.x[3], u.x[4], u.x[5]];
  let trickT;
  function events() {
    const quiet = MENU.has(S.screen);
    for (const [k, a, b, c] of sim.events) {
      const p = quiet ? () => { } : SFX.play;
      if (k === 'hit') { const big = b > 45; view.burst(a, big ? 12 : 4, PAPERS, big ? 5 : 3, .15); p(big ? 'big' : 'hit', .8 + Math.random() * .5); if (big) { view.puff(a, 5, 0xffffff, .35); if (!quiet && !calm) view.kick(.05); } }
      else if (k === 'ko') { view.burst(at(a), 12, PAPERS.concat(TEAM_HEX[a.team]), 4, .19, 5); p(c === 'fall' ? 'fall' : 'ko'); if (!quiet && c !== 'off') feed(a, b, c); if (S.drive && a === S.sel) { toast('You have been let go'); release(); S.sel = null; } if (b && b.alive && Math.random() < .2) say(b); }
      else if (k === 'swing') p('swing'); else if (k === 'fire') { p(b === 'cash' ? 'cash' : b === 'staple' ? 'staple' : b === 'shirt' ? 'thunk' : 'throw'); if (b === 'cash') view.burst([a.x[21], a.x[22], a.x[23]], 1, [0x6fcf7c], 2, .13, 1.5); if (b === 'shirt') view.puff([a.x[21], a.x[22], a.x[23]], 5, 0xffffff, .35); if (Math.random() < .035) say(a); }
      else if (k === 'boom') { view.puff(a, 14, 0xfff2c2, .9, 4); view.puff(a, 8, 0xffa24a, .7, 3); view.burst(a, 16, PAPERS.concat(0xff7eb6, 0x9b5de5), 6, .18, 6); view.ring(a, b, 0xffffff); p('boom'); if (!quiet && !calm) view.kick(.16); }
      else if (k === 'slam') { view.ring(a, b, 0xffd84d); view.puff([a[0], .2, a[2]], 22, 0xe9dcc3, .7, 6); view.burst(a, 20, PAPERS, 7, .2, 6); p('slam'); if (!quiet && !calm) view.kick(.4); }
      else if (k === 'fired') { view.burst(at(a), 22, [0xff7eb6, 0xffc1da], 4, .22, 8); view.puff(at(a), 10, 0xffc1da, .5, 3); p('fired'); }
      else if (k === 'block') { view.burst(a, 3, [0xffffff], 2, .12); p('block'); } else if (k === 'squeak') p('squeak'); else if (k === 'land') { view.puff(a, 2, 0xffffff, .22, 1); if (b === 'cash') { } else p('hit', .5); }
      else if (k === 'splat') { view.burst(a, 16, [0x2c3b16, 0x4d8a2a, 0x7a3a1a, 0xbfe8d4], 4, .09, 4); p('poof'); } else if (k === 'poof') { view.puff(a, 12, 0x9fefff, .6, 2.5); p('poof'); }
      else if (k === 'perk') { say(a, b === 'allhands'); if (b === 'flash') { const q = [a.x[21], a.x[22], a.x[23]]; view.puff(q, 14, 0xfffbe0, .8, 5); view.ring(at(a), 5.4, 0xfff6c0); p('flash'); } if (b === 'bore') { view.ring(at(a), 5.2, 0xc9b6ff); p('zzz'); } if (b === 'puddle') p('slip'); }
      else if (k === 'fx') { const q = at(a); q[1] += .5; if (b === 'heal') { view.burst(q, 7, [0x7fe0a0, 0xffffff], 2, .14, 4); p('heal'); } if (b === 'tape') view.burst(q, 6, [0xe02f1c], 2, .2); if (b === 'freeze') { view.puff(q, 5, 0xbfeaff, .4); p('stamp'); } if (b === 'slip') { view.burst(q, 4, [0xff7eb6], 2, .2); p('stamp'); } if (b === 'slipup') p('slip'); if (b === 'zzz') view.puff(q, 3, 0xc9b6ff, .3, .6); if (b === 'buff') view.burst(q, 5, [0xffd84d], 2, .14, 4); if (b === 'mark') view.burst(q, 5, [0xff4a36], 2, .12); }
      else if (k === 'trick') { if (!quiet) { $('trick').textContent = a.T.name + ' ' + b.replace(/ a (?=[aeiou])/, ' an '); $('trick').className = 'on t' + (a.T.id === 'craig' ? 1 : 0); clearTimeout(trickT); trickT = setTimeout(() => $('trick').className = '', 2300); } say(a, true); if (c === 'wall') p('flash'); if (c === 'undo') { view.ring(at(a), 6, 0xc6f135); p('fired'); } if (c === 'patch') p('stamp'); if (c === 'jets' || c === 'canoe' || c === 'tractor') p('slip'); if (c === 'bots' || c === 'update') { p('squeak'); view.burst(at(a), 14, [0xb4c0c9, 0xffd84d, 0x3fbf6a], 5, .16, 6); } if (c === 'hire') { p('cash'); view.burst(at(a), 16, [0x6fcf7c, 0xffd84d], 5, .2, 6); } if (c === 'drones' || c === 'bust') p('squeak'); if (c === 'tackle') p('slip'); if (c === 'jackpot' || c === 'double') { p('cash'); view.burst(at(a), 22, [0xffd84d, 0xffc400, 0xfff2b0], 6, .16, 6); } }
      else if (k === 'merger') { view.puff(at(a), 20, 0xe9dcc3, 1, 6); if (!quiet) { const nm = S.vs ? S.vs.names[b] : 'Somebody'; $('trick').textContent = `${nm} signed a corporate merger. ${a.T.name} fights everyone now.`; $('trick').className = 'on tm'; clearTimeout(trickT); trickT = setTimeout(() => $('trick').className = '', 3200); say(a, true); p('win'); if (!calm) view.kick(.3); } }
      else if (k === 'hired') view.puff(at(a), 8, 0xffffff, .5, 2);
      else if (k === 'over') { overT = .001; if (S.clash && !S.filed && !filing) file(); for (let i = 0; i < 6; i++) view.burst([(Math.random() - .5) * 14, 6 + Math.random() * 2, (Math.random() - .5) * 14], 22, [0xffd84d, 0x2f6bff, 0xff4a36, 0xffffff, 0x37c26b], 5, .2, 3); if (!quiet) p(a === S.side || S.mode === 'sandbox' ? 'win' : 'lose'); }
    } sim.events.length = 0;
  }
  function feed(v, src, how) { const li = document.createElement('li'), n = u => `<span class="t${u.team > 3 ? 'm' : u.team}">${u.T.name}</span>`; li.innerHTML = src && src !== v && how !== 'fall' ? `${n(src)} ${src.T.ko} ${n(v)}` : `${n(v)} ${pickOne(FEED.fall)}`; const f = $('feed'); f.append(li); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => li.remove(), 4200); }

  function hud() {
    const n = [0, 0, 0, 0, 0, 0, 0, 0], h = n.slice(); for (const u of sim.units) if (u.alive) { n[u.team]++; h[u.team] += u.hp; }
    if (seats() > 2) [...$('many').children].forEach((c, t) => { c.children[0].textContent = n[t]; c.children[2].style.width = 100 * h[t] / (Math.max(...h.slice(0, 4)) || 1) + '%'; c.classList.toggle('out', !n[t]); });
    if (S.clash) { const used = S.vs.merged[S.side]; $('b-merge').disabled = used || S.hold || !!sim.over || sim.n < 60 || S.ff !== null; $('b-merge').textContent = used ? 'Merger used' : 'Corporate merger'; } $('n0').textContent = n[0]; $('n1').textContent = n[1]; $('bar').firstChild.style.width = 100 * h[0] / (h[0] + h[1] || 1) + '%';
    const w = sim.win; $('mid').textContent = w && w.survive ? Math.max(0, Math.ceil(w.survive - sim.t)) + 's to 5:00' : w && w.target && !LEVELS[S.level].boss ? 'Target: ' + byId[w.target].name : '';
    const u = S.sel; $('who').className = u ? 'on' : ''; if (u) { $('wname').textContent = u.T.name; $('wtext').textContent = u.alive ? `${u.kills} let go so far` : 'No longer with the company'; $('whp').firstChild.style.width = 100 * Math.max(0, u.hp) / u.max + '%'; $('b-control').style.display = S.clash ? 'none' : u.alive && u.team === 0 || S.mode === 'sandbox' && u.alive ? '' : 'none'; }
  }
  function finish() {
    if (S.clash && !S.filed) { if (!filing) file(); return; } // wait until the server agrees nothing changed
    endShown = true; const r = sim.over.winner, c = S.mode === 'campaign', L = LEVELS[S.level]; release(); S.sel = null; go('over');
    const best = sim.units.slice().sort((a, b) => b.kills - a.kills || b.dealt - a.dealt)[0], gone = sim.units.filter(u => !u.alive && !u.clone), sev = gone.reduce((n, u) => n + u.T.cost, 0);
    $('rhead').textContent = r === 'draw' ? 'Everyone lost' : c ? (r === 0 ? 'Deal closed' : 'You\'re fired') : (r === 0 ? 'Synergy wins' : 'Disrupt wins');
    $('rtext').textContent = r === 'draw' ? 'The building is available to rent.' : sim.timeout ? 'The meeting ran over, so the healthier company takes it.' : c ? (r === 0 ? (sim.win && sim.win.survive ? 'It is 5 o\'clock. Everybody go home.' : 'The office is yours, including the parking space.') : 'Rethink the org chart and try again.') : 'The other company has been absorbed.';
    $('rstats').innerHTML = `<dt>Employee of the month</dt><dd>${best.T.name}, ${best.kills} let go</dd><dt>Severance owed</dt><dd>${money(sev)}</dd><dt>Meeting length</dt><dd>${Math.round(sim.t)} seconds</dd>`;
    let gain = null, was = S.open; if (c && r === 0) { S.lost[L.id] = 0; if (!S.done.includes(L.id)) { S.done.push(L.id); store.set('won', S.done); if (L.boss) gain = byId.craig; } unlock(S.level + 1); if (S.open > was) gain = byId[LEVELS[S.open].hire]; } else if (c) S.lost[L.id] = (S.lost[L.id] || 0) + 1;
    $('rhire').style.display = gain ? '' : 'none'; if (gain) $('rhire').innerHTML = `<img alt="" src="${pics[gain.id] || ''}"><span><b>${gain.name}</b> joins your team</span>`;
    $('r-skip').style.display = c && r !== 0 && S.lost[L.id] >= 3 && S.open === S.level && S.level < top() ? '' : 'none';
    if (c && L.boss) $('rtext').textContent = r === 0 ? 'Craig has agreed to a code review. He would like it noted that he let you win.' : 'Craig says the logs are very interesting. Try a wider mix of people.';
    if (S.mode !== 'replay') Trophies.check('battle', { sim, side: S.side, win: r === S.side, mode: S.mode, level: S.level, done: S.done, open: S.open, drove: S.drove });
    if (S.mode === 'replay') { const v = S.vs; S.review = { v: 3, key: 'replay', rounds: [Report.summarise(S.rec, { round: v.round, map: S.map, budget: v.budget, names: v.names, armies: S.clash.armies, seed: S.clash.seed, deals: [] })], me: S.side, wins: null, over: false }; S.after = null; return Cup.finished(sim); }
    if (S.clash) return vsFinish(r);
    const last = S.level === LEVELS.length - 1; $('r-next').textContent = c ? (r === 0 ? (last ? 'All levels' : 'Next level') : 'Try again') : 'New random battle';
  }

  // ---- versus: two phones, one code. The server keeps armies secret until both are in; each phone then runs the same battle.
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1], rest = (v, f) => list(v.names.filter((n, t) => t !== v.me && f(t)));
  const other = () => S.vs.names.length > 2 ? 'the others' : S.vs.names[1 - S.side] || 'your opponent', they = () => S.vs.names.length > 2 ? 'are' : 'is';
  const vsLine = () => { const v = S.vs, hot = v.round ? [] : v.names.filter((n, t) => t !== v.me && v.form && v.form[t][2] > 1).map(n => `${n} has won ${v.form[v.names.indexOf(n)][2]} in a row. `), s = (v.pot ? `${num(v.pot)} options in the pot. ` : v.stake ? 'Somebody could not cover the stake, so this one is for fun. ' : '') + hot.join('') + v.names.map((n, t) => `${n} ${v.wins[t]}`).join(', ') + '. ', gone = rest(v, t => v.away[t]), busy = rest(v, t => !v.ready[t] && !v.away[t]); return s + (busy ? `${busy} ${/ and /.test(busy) ? 'are' : 'is'} hiring.` : gone ? `${gone} stepped out.` : `${other().replace(/^t/, 'T')} ${they()} ready.`); };
  const waitLine = v => { const w = rest(v, t => !v.ready[t]); return w ? `Waiting for ${w}.` + (rest(v, t => !v.ready[t] && v.away[t]) && v.names.length > 2 ? ' Anyone who has left gets skipped shortly.' : rest(v, t => v.away[t]) ? ' They have stepped out. Your team is saved.' : '') : 'Here we go.'; };
  let played = '', wantReady = false;
  const lastReview = () => { const d = store.get('review', null); return d && d.v === 3 ? d : null; };
  const vkey = v => v.code + ':' + v.game + ':' + v.round;
  function lobby(code) {
    Versus.leave(); S.vs = null; go('versus'); $('versus').className = code ? 'invited' : ''; $('v-error').textContent = ''; $('v-last').style.display = !code && lastReview() ? '' : 'none'; $('v-name').value = Versus.name; $('v-code').value = code || ''; $('v-bet').style.display = code ? 'none' : ''; purse(); Trophies.refresh(); if (code) Versus.call('peek', { code }).then(p => { if (S.screen === 'versus' && $('v-code').value === code && p.stake) { const w = p.names[0]; $('v-start').firstElementChild.textContent = p.mine ? 'You are already in this one. Join to pick up where you left off.' : `${w} has put ${num(p.stake)} options on this. Joining costs you the same, and the winner takes the pot.`; } }, () => { }); $('v-join').textContent = code ? 'Join the match' : 'Join'; if (code) $('v-start').firstElementChild.textContent = 'You have been challenged. Put in your name and join. You all hire in secret, then watch the same fight.';
  }
  async function enter(op) {
    const n = $('v-name').value.trim(); if (n.length < 3) { $('v-error').textContent = 'Put your name in first, three letters or more.'; $('v-name').focus(); return; } Versus.name = n; $('v-error').textContent = ''; $('v-host').disabled = $('v-join').disabled = true; played = ''; wantReady = false;
    try {
      const code = $('v-code').value.trim().toLowerCase(); // a typed code has not said yet that there are options riding on it
      if (op === 'join' && $('versus').className !== 'invited' && /^[a-z]{5}$/.test(code)) { const p = await Versus.call('peek', { code }); if (p.stake && !p.mine) return lobby(code); }
      const v = await Versus.send(op, { size: S.size, stake: S.stake, code: $('v-code').value.trim().toLowerCase() }); history.replaceState(null, '', location.pathname + '#' + v.code); } catch (e) { $('v-error').textContent = e.message; } finally { $('v-host').disabled = $('v-join').disabled = false; }
  }
  Versus.fail = e => { if (e.status === 404) { home(); toast(e.message); } else if (S.screen === 'versus') $('v-error').textContent = e.message; };
  Versus.on = v => {
    S.side = v.me;
    if (v.names.includes(null)) {
      $('v-pot').textContent = v.stake ? `Playing for ${num(v.stake)} options each. The winner takes the pot.` : '';
      const here = v.names.filter(n => n !== null); $('versus').className = 'waiting'; $('v-big').textContent = v.code; $('v-link').textContent = inviteUrl(v.code);
      $('v-status').textContent = v.names.length === 2 ? 'Waiting for them to join…' : `${here.length} of ${v.names.length} here: ${list(here)}.`; $('v-begin').style.display = v.me === 0 && here.length > 1 ? '' : 'none'; $('v-begin').textContent = `Start with ${here.length}`; return;
    }
    if (S.screen === 'versus') { $('v-error').textContent = ''; if (v.done !== null) { if (v.stake) { Versus.leave(); lobby(); $('v-error').textContent = 'That match is over. Start a new one.'; return; } Versus.send('rematch').catch(Versus.fail); return; } return hiring(v); }
    if (S.screen === 'review' && S.after && S.after.over && v.stake && v.done !== null && !S.asked) { const w = v.names.findIndex((n, t) => t !== v.me && v.again[t] !== null); if (w >= 0) $('rv-status').textContent = `${v.names[w]} wants ${['a rematch for nothing', 'a rematch', 'double or nothing'][v.again[w]]}.`; return; }
    if (S.mode === 'versus' && S.screen === 'battle') return sync(v);
    if (S.mode !== 'versus' || S.screen !== 'setup') return;
    if (v.done !== null && v.game === S.vs.game) { const w = v.names[v.done], y = v.done === v.me; body.classList.remove('locked'); wantReady = false; lobby(); $('v-error').textContent = y ? `${w === undefined ? '' : 'They left, so the match is yours.'}${v.pot ? ` ${num(v.pot)} options are in your account.` : ''}` : `You were gone a while, so ${w} took the match.`; return; }
    $('b-claim').style.display = v.deserted ? '' : 'none';
    if (vkey(v) === vkey(S.vs)) {
      S.vs = v; if (v.clash && played !== vkey(v)) { if (v.voted[v.me]) return; played = vkey(v); wantReady = false; body.classList.remove('locked'); S.clash = { ...v.clash, mergers: v.mergers }; fight(); return; }
      if (wantReady && !v.ready[v.me]) sendTeam(); $('ltext').textContent = vsLine(); $('lockedtext').textContent = waitLine(v);
    } else if (v.game > S.vs.game || v.game === S.vs.game && v.round > S.vs.round) hiring(v); // the match moved on without us
    else if (wantReady) $('lockedtext').textContent = `Waiting for ${other()} to finish watching.`;
  };
  const inviteUrl = code => location.origin + '/hostile-takeover#' + code;
  function hiring(v) {
    S.mode = 'versus'; S.side = v.me; S.vs = v; S.map = v.map; S.clash = null; S.undo = []; S.erase = S.squad = false; wantReady = false; body.classList.remove('locked');
    const m = MAPS[S.map], q = zoneOf(S.side), got = []; let left = v.budget; // last round's team comes along if it still fits
    S.army = store.get('vs', []).map(a => [a[0], S.side, q.sx ? q.sx * Math.max(1.2, Math.abs(a[2])) : a[2], Math.abs(a[3]) * q.sz]).filter(a => { const u = byId[a[0]]; if (!u || got.length >= DATA.VERSUS.max[seats()] || got.some(g => Math.hypot(g[2] - a[2], g[3] - a[3]) < .36 * (byId[g[0]].scale + u.scale)) || u.secret || u.cost > left || Math.abs(a[2]) > m.w / 2 - .5 * u.scale || Math.abs(a[3]) > m.d / 2 - .5 * u.scale || m.boxes.some(b => Math.abs(a[2] - b.x) < b.w / 2 + .3 * u.scale && Math.abs(a[3] - b.z) < b.d / 2 + .3 * u.scale)) return false; left -= u.cost; got.push(a); return true; });
    $('setup').className = 'versus'; enterSetup();
  }
  function sendTeam() { return Versus.send('ready', { game: S.vs.game, round: S.vs.round, army: S.army }).catch(e => { if (e.status === 400) { wantReady = false; body.classList.remove('locked'); toast(e.message); } }); }
  function lockIn() { if (!S.army.length) return toast('Hire somebody first'); save(); wantReady = true; body.classList.add('locked'); $('lockedtext').textContent = waitLine(S.vs); sendTeam(); }

  // ---- corporate merger. A press lands on an exact step of the battle, and the server passes it to everyone. A phone that is
  // already past that step replays the same battle up to it and carries on from there, so all phones still show one fight.
  const order = l => l.slice().sort((a, b) => a.t - b.t || a.by - b.by);
  function sync(v) {
    if (!S.clash || vkey(v) !== played) return; S.vs.merged = v.merged; const now = order(v.mergers), had = S.clash.mergers, id = d => d.t + ':' + d.by, changed = now.filter(d => !had.some(h => id(h) === id(d))).concat(had.filter(d => !now.some(h => id(h) === id(d)))); if (!changed.length) return;
    S.clash.mergers = sim.deals = now; const t = Math.min(...changed.map(d => d.t)); if (sim.n <= t && !sim.over) return foresee();
    filing = null; S.filed = endShown = false; overT = 0; build(true); S.ff = t; foresee(); view.wipe && view.wipe(); $('feed').innerHTML = ''; $('trick').textContent = 'Hold on. Somebody signed something.'; $('trick').className = 'on tm';
  }
  async function merge() {
    if (S.hold || !sim || sim.over || S.ff !== null || !S.clash) return; const v = S.vs, key = played; S.hold = true; $('b-merge').disabled = true; $('b-merge').textContent = 'Signing…';
    try { const s = await Versus.send('merge', { game: v.game, round: v.round, t: sim.n }); if (s && played === key && !s.mergers.some(d => d.by === S.side)) toast('Too late. The round is already decided.'); } catch (e) { toast(e.message); } finally { S.hold = false; }
  }
  // Report the winner. The server refuses if a merger came in that this phone has not played, and its answer goes through sync().
  let filing = null;
  async function file() {
    const v = S.vs, tag = filing = {}, win = sim.over.winner === 'draw' ? DATA.DRAW : sim.over.winner;
    for (let i = 0; i < 12 && filing === tag; i++) {
      try { const s = await Versus.send('result', { game: v.game, round: v.round, win, mergers: S.clash.mergers.length }); if (filing !== tag) return; if (!s || vkey(s) !== vkey(v) || s.voted[v.me]) { S.filed = true; return; } } catch (e) { if (i > 1 && filing === tag) S.filed = true; }
      await new Promise(f => setTimeout(f, 700));
    } if (filing === tag) S.filed = true;
  }
  on('b-merge', merge);

  function vsFinish(r) {
    const v = S.vs, w = r === 'draw' ? DATA.DRAW : r, n = v.wins.slice(), won = w !== DATA.DRAW; if (won) n[w]++; const over = won && n[w] >= DATA.VERSUS.wins[n.length], mine = w === S.side, two = n.length === 2;
    $('rhead').textContent = !won ? 'Nobody wins that one' : over ? (mine ? `You beat ${other()}` : two ? `${v.names[w]} beat you` : `${v.names[w]} wins the match`) : mine ? 'You win the round' : `${v.names[w]} wins the round`;
    $('rtext').textContent = `${over ? 'Final score' : 'Match score'}: ${v.names.map((x, t) => `${x} ${n[t]}`).join(', ')}.` + (over || v.round > 3 ? '' : ' Next round has a bigger budget.'); $('r-next').textContent = over ? 'Rematch' : 'Next round'; S.after = { v, n, over };
    const key = v.code + ':' + v.game, old = lastReview(), rounds = old && old.key === key ? old.rounds.filter(R => R.round !== v.round) : [], R = Report.summarise(S.rec, { round: v.round, map: S.map, budget: v.budget, names: v.names, armies: S.clash.armies, seed: S.clash.seed, deals: S.clash.mergers });
    rounds.push(R); S.review = { v: 3, key, rounds, me: v.me, wins: n, over }; store.set('review', S.review); Review.replay(R, saved); { const y = (won && !mine && R.why[S.side][0]) || R.why.flat()[0]; if (y && !over) $('rtext').textContent += ' ' + y; }
    Trophies.check('round', { R, me: v.me, win: mine }); if (over) { Trophies.check('match', { win: mine, me: v.me, wins: n, rounds, pot: v.pot, doubled: S.doubled === key }); S.asked = false; review(false); settled(v, mine); }
  }
  // Say what the match did to your balance, once the server has settled up.
  async function settled(v, mine) { const key = vkey(v); for (let i = 0; i < 6; i++) { const m = await Trophies.refresh(); if (S.screen !== 'review' || !S.after || vkey(S.after.v) !== key) return; if (m && (!m.riding || !v.pot)) { const bonus = Versus.st && Versus.st.game === v.game && Versus.st.bonus || 1, T = S.review.rounds.at(-1).turn, early = bonus > 1 ? `The last round turned ${T ? Math.round(T.t / S.review.rounds.at(-1).t * 100) + '% of the way in' : 'early'}, so the pot ${bonus === 2 ? 'doubled' : 'grew by 25%'}. ` : ''; $('rv-purse').textContent = (v.pot ? (mine ? `You won ${num(Math.round(v.pot * bonus) - v.stake)} options. ${early}` : `You lost ${num(v.stake)} options. `) + `Balance: ${num(m.bal)}. ` : '') + (Math.abs(m.streak) > 1 ? Trophies.streak(m.streak) + '.' : ''); return; } await new Promise(f => setTimeout(f, 1500)); } }
  function purse() { const m = Trophies.me; $('v-purse').textContent = m ? `You have ${num(m.bal)} options. They are pretend. The winner takes the pot, doubled if the last round turns before halfway, or 25% bigger before three quarters.` : 'Pretend stock options. The winner takes the pot.'; for (const b of $('v-stake').children) b.disabled = !!m && +b.dataset.v > m.bal; if (m && S.stake > m.bal) { S.stake = 0; for (const b of $('v-stake').children) b.setAttribute('aria-pressed', b.dataset.v === '0'); } }
  // ---- the performance review: one round, or the whole match once it is over
  function saved(R) { const d = S.review; if (d && d.rounds.includes(R)) store.set('review', d); Review.fill(R); }
  function review(one) {
    const d = S.review, live = S.screen === 'over'; go('review'); $('rv-status').textContent = ''; $('rv-next').style.display = live ? '' : 'none'; $('rv-next').textContent = S.after && S.after.over ? 'Rematch' : 'Next round'; $('rv-purse').textContent = ''; $('rv-double').style.display = live && S.after && S.after.over && S.after.v.stake ? '' : 'none'; if (S.mode === 'replay') $('rv-next').style.display = 'none'; $('rv-back').textContent = one ? 'Back' : 'Done'; S.revOne = one;
    Review.open({ rounds: one ? d.rounds.slice(-1) : d.rounds, one, me: d.me, wins: one ? null : d.wins, pics, saved });
  }
  on('r-review', () => review(true)); on('rv-next', () => vsNext(1)); on('rv-double', () => vsNext(2)); on('b-claim', () => Versus.send('claim').catch(e => toast(e.message))); on('rv-back', () => S.revOne ? go('over') : S.vs ? home() : lobby()); on('v-last', () => { S.review = lastReview(); if (S.review) review(false); });
  async function vsNext(want = 1) {
    const { v, n, over } = S.after; if (over) { const lock = x => { for (const b of ['r-next', 'rv-next', 'rv-double']) $(b).disabled = x; }; S.asked = true; lock(true); try { for (let i = 0; i < (v.stake ? 200 : 20) && S.vs && S.screen !== 'title'; i++) { const s = await Versus.send('rematch', { want }); if (!s) return; if (s.game > v.game) { S.doubled = s.stake > v.stake ? s.code + ':' + s.game : ''; return hiring(s); } const who = v.stake ? rest(s, t => s.again[t] === null) : ''; $('rtext').textContent = $('rv-status').textContent = s.done === null ? `Waiting for ${other()} to finish watching.` : who ? `Waiting for ${who} to say yes${want === 2 ? ' to double or nothing' : ''}.` : 'Setting it up…'; await new Promise(f => setTimeout(f, 1500)); } } catch (e) { toast(e.message); } finally { S.asked = false; lock(false); $('rv-status').textContent = ''; } return; }
    const rd = DATA.VERSUS.rounds, [map, b] = rd[Math.min(v.round + 1, rd.length - 1)]; hiring({ ...v, round: v.round + 1, wins: n, map, budget: b, ready: n.map(() => false), voted: n.map(() => false), mergers: [], clash: null });
  }
  on('v-host', () => enter('host')); on('v-begin', () => Versus.send('begin').catch(Versus.fail)); for (const [box, key] of [['v-size', 'size'], ['v-stake', 'stake']]) $(box).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S[key] = +b.dataset.v; for (const c of $(box).children) c.setAttribute('aria-pressed', c === b); SFX.play('tap'); }); on('v-join', () => enter('join')); on('b-unready', () => { wantReady = false; body.classList.remove('locked'); Versus.send('unready', { game: S.vs.game, round: S.vs.round }).catch(() => { }); });
  on('v-share', () => share(inviteUrl(Versus.st.code), `${Versus.name} challenges you to a Hostile Takeover`));
  async function share(u, t) { if (navigator.share) { try { await navigator.share({ title: 'Hostile Takeover', text: t, url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(u); toast('Link copied'); } catch (e) { toast('Copy the link below'); } }
  $('v-code').addEventListener('keydown', e => { if (e.key === 'Enter') enter('join'); });
  addEventListener('hashchange', () => { const c = location.hash.slice(1).toLowerCase(); if (/^[a-z]{5}$/.test(c) && !(Versus.st && Versus.st.code === c)) lobby(c); if (/^[a-z]{6}$/.test(c)) { Versus.leave(); S.clash = S.vs = null; body.classList.remove('locked'); Cup.open(c); } });

  // ---- possession
  const ctl = { mx: 0, mz: 0, atk: false }, keys = {}, stick = { x: 0, y: 0 };
  function possess(u) { S.sel = u; S.drive = S.drove = true; u.ctrl = ctl; body.classList.add('driving'); Object.assign(view.look, { dist: 6.2 * Math.max(1, u.s * .85), pitch: .32, yaw: u.yaw + Math.PI }); }
  function release() { if (S.drive) { if (S.sel) S.sel.ctrl = null; if (sim && sim.running) { view.look.dist = 20; view.look.pitch = .5; } } S.drive = false; ctl.atk = false; stick.x = stick.y = 0; body.classList.remove('driving'); $('stick').firstElementChild.style.transform = ''; }
  function steer(dt) {
    const L = view.look, k = (a, b) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0), x = stick.x + k('KeyD', 'KeyA') + k('ArrowRight', 'ArrowLeft'), y = -stick.y + k('KeyW', 'KeyS') + k('ArrowUp', 'ArrowDown'), sn = Math.sin(L.yaw), cs = Math.cos(L.yaw);
    if (S.drive && S.sel) { const u = S.sel, m = Math.max(1, Math.hypot(x, y)); ctl.mx = (cs * x - sn * y) / m; ctl.mz = (-sn * x - cs * y) / m; ctl.atk = ctl.hold || !!keys.Space; L.x = u.x[3]; L.y = u.x[7] + .7 * u.s; L.z = u.x[5]; if (Math.hypot(x, y) > .2 && !drag.n) { let d = u.yaw + Math.PI - L.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 2.4) L.yaw += d * dt * .9; } return; }
    if (S.screen === 'setup' || S.screen === 'battle') { const v = L.dist * .7 * dt; L.x += (cs * x - sn * y) * v; L.z += (-sn * x - cs * y) * v; L.yaw += k('KeyE', 'KeyQ') * dt * 1.6; if (x || y) S.auto = false; if (S.screen === 'battle' && S.sel && S.sel.alive) { L.x = S.sel.x[3]; L.z = S.sel.x[5]; } else if (S.screen === 'battle' && S.auto) follow(dt); }
    lim();
  }
  // Frame whoever is still standing, closing in as the fight tightens.
  function follow(dt) {
    let x = 0, z = 0, n = 0, r = 0; for (const u of sim.units) if (u.alive) { x += u.x[6]; z += u.x[8]; n++; } if (!n) return; x /= n; z /= n; for (const u of sim.units) if (u.alive) r += Math.hypot(u.x[6] - x, u.x[8] - z); r /= n;
    const L = view.look, k = 1 - Math.exp(-dt * 1.4), p = innerWidth / innerHeight < .9; L.x += (x - L.x) * k; L.z += (z - L.z) * k; L.y += (.6 - L.y) * k; if (S.auto !== 'zoomed') L.dist += (Math.max(p ? 13 : 10, r * (p ? 2.9 : 2) + (p ? 6 : 5)) - L.dist) * k * .7;
  }
  function lim() { const L = view.look; L.x = Math.max(-16, Math.min(16, L.x)); L.z = Math.max(-19, Math.min(19, L.z)); L.pitch = Math.max(.12, Math.min(1.5, L.pitch)); L.dist = Math.max(S.drive ? 3.5 : 6, Math.min(58, L.dist)); }

  // ---- pointer input. Hiring: tap places, hold then drag paints a line, drag pans. Watching: drag orbits, tap selects.
  const cv = $('view'), pts = new Map(), drag = { n: 0, moved: false, paint: false, orbit: false, last: null, d: 0, a: 0, timer: 0 };
  const pan = (dx, dy) => { const L = view.look, k = L.dist * 1.0 / cv.clientHeight, sn = Math.sin(L.yaw), cs = Math.cos(L.yaw), f = dy * k / Math.max(.35, Math.sin(L.pitch)); L.x -= cs * dx * k + sn * f; L.z -= -sn * dx * k + cs * f; };
  const act = (x, y, quiet) => { if (S.erase) { const u = view.pick(x, y, S.mode !== 'sandbox' ? sim.units.filter(u => u.team === S.side) : sim.units); if (u) fireUnit(u); return; } const g = view.ground(x, y); if (g) hire(g[0], g[1], quiet); };
  cv.addEventListener('pointerdown', e => {
    SFX.unlock(); cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag.n = pts.size;
    if (drag.n === 1) { drag.moved = false; drag.paint = false; drag.orbit = e.button > 0 || S.screen !== 'setup'; drag.btn = e.button; drag.sx = e.clientX; drag.sy = e.clientY; clearTimeout(drag.timer); if (S.screen === 'setup' && !drag.orbit) drag.timer = setTimeout(() => { if (!drag.moved && pts.size === 1) { drag.paint = true; drag.last = null; act(drag.sx, drag.sy, true); } }, 260); }
    else { clearTimeout(drag.timer); drag.moved = true; drag.paint = false; const [a, b] = [...pts.values()]; drag.d = Math.hypot(a.x - b.x, a.y - b.y); drag.a = Math.atan2(b.y - a.y, b.x - a.x); drag.cx = (a.x + b.x) / 2; drag.cy = (a.y + b.y) / 2; }
  });
  cv.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) { ghost(e); return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; const L = view.look; if (MENU.has(S.screen)) return;
    if (pts.size === 1) {
      if (!drag.moved && !drag.paint && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 9) { drag.moved = true; clearTimeout(drag.timer); }
      if (drag.paint) { const g = view.ground(e.clientX, e.clientY); if (!g) return; if (!drag.last || Math.hypot(g[0] - drag.last[0], g[1] - drag.last[1]) > (S.squad ? 3.4 : 1.15) * byId[S.pick].scale || S.erase) { drag.last = g; act(e.clientX, e.clientY, true); } return; }
      if (drag.moved) { if (drag.orbit) { L.yaw -= dx * .006; L.pitch += dy * .005; } else pan(dx, dy); }
    } else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(b.y - a.y, b.x - a.x), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; L.dist *= drag.d / (d || 1); if (S.auto) S.auto = 'zoomed'; let t = an - drag.a; t = Math.atan2(Math.sin(t), Math.cos(t)); L.yaw += t;
      if (S.screen === 'setup') L.pitch += (cy - drag.cy) * .005; else if (!S.drive) { pan(cx - drag.cx, cy - drag.cy); if (Math.hypot(cx - drag.cx, cy - drag.cy) > 5) { S.sel = null; S.auto = false; } } drag.d = d; drag.a = an; drag.cx = cx; drag.cy = cy;
    } lim();
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); drag.n = pts.size; clearTimeout(drag.timer); if (drag.n || drag.moved || drag.paint || e.type === 'pointercancel' || drag.btn > 0) return;
    if (S.screen === 'setup') act(e.clientX, e.clientY); else if (S.screen === 'battle' && !S.drive) { const u = view.pick(e.clientX, e.clientY, sim.units.filter(u => u.alive)); S.sel = u; if (u) { SFX.play('tap'); view.look.dist = Math.min(view.look.dist, 14); } }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('wheel', e => { e.preventDefault(); if (S.screen === 'title') return; view.look.dist *= Math.exp(e.deltaY * .0012); if (S.auto) S.auto = 'zoomed'; lim(); }, { passive: false });
  function ghost(e) { const g = e.pointerType === 'mouse' && S.screen === 'setup' && !S.erase && view.ground(e.clientX, e.clientY); view.ghost.visible = !!g; if (g) { view.ghost.position.set(g[0], .06, g[1]); const s = byId[S.pick].scale, ok = canStand(g[0], g[1], s) && !(S.mode !== 'sandbox' && ownerAt(g[0], g[1]) !== S.side); view.ghost.scale.setScalar(s); view.ghost.material.color.setHex(ok ? TEAM_HEX[Math.max(0, ownerAt(g[0], g[1]))] : 0x333333); } }
  addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.target.closest && e.target.closest('button') && e.code === 'Space' && !S.drive) return; keys[e.code] = true; if (e.repeat) return; if (e.code === 'Space') { e.preventDefault(); if (S.screen === 'setup') fight(); else if (S.screen === 'battle' && !S.drive) $('b-pause').click(); } if (e.code === 'KeyF' && S.screen === 'battle') $('b-slow').click(); if (e.code === 'KeyZ' && S.screen === 'setup') $('t-undo').click(); if (e.code === 'Escape') { if (S.drive) release(); else if (S.screen === 'battle' && !S.clash) $('b-edit').click(); } });
  addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  const st = $('stick'); let sid = null; const sm = e => { if (e.pointerId !== sid) return; const b = st.getBoundingClientRect(); let x = (e.clientX - b.left) / b.width * 2 - 1, y = (e.clientY - b.top) / b.height * 2 - 1; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } stick.x = x; stick.y = y; st.firstElementChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; };
  st.addEventListener('pointerdown', e => { sid = e.pointerId; st.setPointerCapture(sid); sm(e); }); st.addEventListener('pointermove', sm); const se = e => { if (e.pointerId === sid) { sid = null; stick.x = stick.y = 0; st.firstElementChild.style.transform = ''; } }; st.addEventListener('pointerup', se); st.addEventListener('pointercancel', se);
  $('b-hit').addEventListener('pointerdown', () => { ctl.hold = true; }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('b-hit').addEventListener(t, () => { ctl.hold = false; });

  // ---- buttons
  on('b-campaign', levels); on('b-sandbox', () => setup('sandbox')); on('b-versus', () => lobby()); on('b-cup', () => Cup.front()); on('b-records', () => Trophies.open()); on('cup-back', () => location.hash ? Cup.front() : home()); on('rec-back', home); on('v-back', home); on('b-exit', () => { save(); if (S.mode === 'campaign') { levels(); demo(); } else if (S.mode === 'cup') Cup.back(); else home(); }); on('b-start', fight);
  document.querySelector('[data-go]').addEventListener('click', () => { SFX.unlock(); home(); });
  $('levellist').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { SFX.unlock(); setup('campaign', +b.dataset.l); } });
  $('tabs').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; S.dept = b.dataset.d; S.pick = UNITS.find(u => u.dept === S.dept && allowed(u)).id; S.erase = false; const x = $('tabs').scrollLeft; cards(); $('tabs').scrollLeft = x; refresh(); SFX.play('tap'); $('tabs').querySelector('[aria-pressed=true]').scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
  $('cards').addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (!b) return; S.pick = b.dataset.u; S.erase = false; document.querySelectorAll('#cards button').forEach(c => c.setAttribute('aria-pressed', c === b)); info(); refresh(); SFX.play('tap'); });
  on('t-erase', () => { S.erase = !S.erase; refresh(); }); on('t-squad', () => { S.squad = !S.squad; S.erase = false; refresh(); });
  on('t-undo', () => { if (!S.undo.length) return; S.army = S.undo.pop(); build(false); refresh(); }); on('t-clear', () => { S.undo.push(S.army); S.army = []; build(false); refresh(); });
  on('t-map', () => { const k = Object.keys(MAPS); S.map = k[(k.indexOf(S.map) + 1) % k.length]; const m = MAPS[S.map]; S.army = S.army.filter(a => Math.abs(a[2]) < m.w / 2 - .4 && Math.abs(a[3]) < m.d / 2 - .4 && !m.boxes.some(b => Math.abs(a[2] - b.x) < b.w / 2 + .3 && Math.abs(a[3] - b.z) < b.d / 2 + .3)); build(false); refresh(); });
  on('t-shuffle', () => { S.undo.push(S.army); shuffle(); build(false); refresh(); });
  const shuffle = () => { if (S.mode === 'versus' || S.mode === 'cup') { S.army = randomArmy(budget(), S.side); return; } const b = 1500 + Math.floor(Math.random() * 6) * 700; S.army = randomArmy(b, 0).concat(randomArmy(b, 1)); };
  on('b-edit', () => S.mode === 'replay' ? Cup.back() : enterSetup()); on('b-pause', () => { S.paused = !S.paused; press('b-pause', S.paused); }); on('b-slow', () => { S.slow = !S.slow; press('b-slow', S.slow); }); on('b-sound', () => { SFX.on = !SFX.on; press('b-sound', SFX.on); });
  on('b-control', () => { if (S.sel && S.sel.alive) possess(S.sel); }); on('b-unpick', () => { S.sel = null; }); on('b-leave', release);
  on('r-skip', () => { unlock(S.level + 1); setup('campaign', S.level + 1); }); on('r-again', fight); on('r-edit', enterSetup); on('r-next', () => { if (S.mode === 'replay') return Cup.after(); if (S.mode === 'versus') return vsNext(); if (S.mode === 'sandbox') { S.undo.push(S.army); shuffle(); fight(); } else if (sim.over.winner !== 0) enterSetup(); else if (S.level === LEVELS.length - 1) { levels(); demo(); } else setup('campaign', S.level + 1); });

  // ---- loop
  let last = performance.now(), slowN = 0, frames = 0, tick = 0;
  function loop(t) { if (!window.__manual) requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; frameStep(Math.min(.05, Math.max(0, raw))); quality(raw); }
  function frameStep(dt) {
    if (S.screen === 'review') return; // the page covers the office, so save the battery
    if (MENU.has(S.screen)) { if (!calm) view.look.yaw += dt * .09; if (sim.over) { demoT += dt; if (demoT > 4) demo(); } }
    if (S.ff !== null) { const t0 = performance.now(); while (sim.n < S.ff && !sim.over && performance.now() - t0 < 28) { sim.step(); sim.events.length = 0; } acc = 0; if (sim.n >= S.ff || sim.over) S.ff = null; } // catching up after a rewind
    let sp = (S.paused && S.screen === 'battle') || S.hold || S.ff !== null ? 0 : S.slow ? .22 : 1; if (overT) { overT += dt; if (overT < 1.4) sp = Math.min(sp, .3); if (overT > 2.1 && !endShown && S.screen === 'battle') finish(); }
    if (dramaT > 0) { dramaT -= dt; if (dramaT > 1.5 && !S.drive) sp = Math.min(sp, .3); if (dramaT <= 0 || S.screen !== 'battle') { dramaT = 0; $('turning').className = ''; } }
    acc += dt * sp; let n = 0; while (acc >= DT && n++ < 4) { sim.step(); acc -= DT; } if (acc > DT) acc = 0; turning(); events(); steer(dt);
    const s = S.sel; view.sel.visible = !!s && s.alive && !S.drive; if (s) { view.sel.position.set(s.x[6], .06, s.x[8]); view.sel.scale.setScalar(s.s); if (!s.alive && S.screen === 'battle') S.sel = null; } if (S.screen !== 'setup') view.ghost.visible = false;
    view.frame(sim, acc / DT, dt * Math.max(sp, .0001)); moveBubbles(dt * Math.max(.35, sp)); if ((tick++ & 3) === 0 && (S.screen === 'battle' || S.screen === 'over')) hud();
  }
  // Drop resolution, then shadows, if the device cannot keep up.
  function quality(raw) { if (raw > .25 || document.hidden) return; frames++; if (raw > 1 / 38) slowN++; if (frames >= 90) { if (slowN > 45) { if (view.dpr > 1.01) { view.dpr = Math.max(1, view.dpr - .4); view.resize(); } else if (view.r.shadowMap.enabled) { view.r.shadowMap.enabled = false; view.sun.castShadow = false; view.scene.traverse(o => { if (o.material && o.material.needsUpdate !== undefined) o.material.needsUpdate = true; }); } } frames = slowN = 0; } }
  addEventListener('resize', () => { view.resize(); if (S.screen === 'setup') body.style.setProperty('--hire', $('hire').offsetHeight + 'px'); });
  function pickOne(a) { return a[Math.floor(Math.random() * a.length)]; }

  // What trophies.js and cup.js may use.
  const app = { S, store, go, toast, share, money: () => { if (S.screen === 'versus') purse(); },
    setRoom(r) { S.mode = 'cup'; S.side = 0; S.vs = S.clash = null; S.room = r; S.map = r.map; S.undo = []; S.erase = S.squad = false; S.army = r.army.map(a => a.slice()); $('setup').className = 'versus'; enterSetup(); },
    replay(o) { S.mode = 'replay'; S.side = o.side; S.map = o.map; S.vs = { code: o.code, game: 0, round: o.round, names: o.names, wins: [0, 0], me: o.side, budget: o.budget, merged: [true, true], stake: 0, pot: o.pot || 0, prize: !!o.pot }; S.clash = { seed: o.seed, armies: o.armies, mergers: [] }; fight(); },
    leaveFight() { S.vs = S.clash = null; S.side = 0; S.mode = 'demo'; S.sel = null; release(); demo(); } };
  function boot() {
    Trophies.init(app); Cup.init(app);
    { const h = location.hash; home(); if (h) history.replaceState(null, '', location.pathname + h); } setTimeout(() => { try { pics = view.portraits(); } catch (e) { console.warn(e); } if (S.screen === 'setup') cards(); $('title').classList.add('ready'); }, 30);
    const c = location.hash.slice(1).toLowerCase(); if (/^[a-z]{5}$/.test(c)) lobby(c); else if (/^[a-z]{6}$/.test(c)) Cup.open(c);
    if (Versus.name) Trophies.refresh();
    requestAnimationFrame(loop);
  }
  window.__game = { S, view, get sim() { return sim; }, setup, fight, frameStep, randomArmy, demo, build, enterSetup, possess, go, finish };
  boot();
})();
