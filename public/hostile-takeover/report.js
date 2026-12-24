// Hostile Takeover: what happened in a battle, and why. No drawing here: it also runs in the what-if worker and in Node.
// Recorder watches a Sim. summarise() turns the recording into plain data. match() adds up the rounds of a match.
// Everything said about a battle is counted from the recording or from replays; nothing is guessed.
(function (root) {
  const { byId, UNITS, MAPS, DRAW } = root.DATA, DT = 1 / 60;
  const low = n => /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n; // keeps HR, CEO, QA and 10x as they are
  const some = (n, id) => { const N = low(byId[id].name.replace(/^The /, '')); return n === 1 ? N : N.endsWith('man') ? N.slice(0, -2) + 'en' : N + 's'; };
  const count = (n, id) => `${n} ${some(n, id)}`, a1 = id => { const s = some(1, id); return (/^([aeioAEIO]|HR)/.test(s) ? 'an ' : 'a ') + s; };
  const pct = x => Math.round(x * 100) + '%', secs = t => { const n = Math.round(t); return n === 1 ? '1 second' : n + ' seconds'; }, money = n => '$' + Math.round(n).toLocaleString('en-US');

  // Players are teams 0 to 3. Teams 4 and up are corporate mergers, which fight everybody.
  const eight = () => [0, 0, 0, 0, 0, 0, 0, 0], sum = a => a.reduce((n, v) => n + v, 0);
  class Recorder {
    constructor(sim) {
      this.s = sim; sim.rec = this; this.n = sim.sides; this.u = new Map(); this.kos = []; this.line = []; this.step = 0; this.hits = {}; this.bosses = [];
      this.count = {}; for (const k of ['slip', 'zzz', 'freeze', 'stun', 'block', 'fired', 'fall']) this.count[k] = eight();
      this.max0 = eight(); this.alone = []; this.gone = []; for (const u of sim.units) { this.of(u); this.max0[u.team] += u.max; } this.sample();
    }
    of(u) { let o = this.u.get(u.id); if (!o) this.u.set(u.id, o = { id: u.T.id, team: u.team, clone: !!u.clone, born: this.s.t, dmg: 0, heal: 0, kos: 0, taken: 0, died: null, by: null, out: 0, nap: 0, high: 0, slid: 0 }); return o; }
    // The fight keeps wobbling on after it is decided, for as long as each phone shows it, so nothing counts after that.
    hurt(v, amt, src) { if (this.s.over) return; this.of(v).taken += amt; if (src && src.team !== v.team) { this.of(src).dmg += amt; const k = v.team + ' ' + src.team + ' ' + src.T.id; this.hits[k] = (this.hits[k] || 0) + amt; } }
    heal(amt, src) { if (!this.s.over) this.of(src).heal += amt; }
    event(k, a, b, c) {
      if (k === 'over') { this.end = this.s.t; this.sample(); } if (this.s.over) return;
      if (k === 'ko') { const o = this.of(a); o.died = this.s.t; o.at = [a.x[6], a.x[8]]; const f = b && b.team !== a.team ? this.of(b) : null; if (f) { f.kos++; o.by = b.id; } if (c === 'fall') this.count.fall[a.team]++; this.kos.push({ t: this.s.t, u: a.id, by: f ? b.id : 0, fall: c === 'fall' }); }
      else if (k === 'fired') { this.count.fired[a.team]++; this.of(a).fired = true; }
      else if (k === 'block') { if (b) this.count.block[b.team]++; }
      else if (k === 'merger') { this.of(a).drop = true; this.bosses.push({ u: a.id, by: b, t: this.s.t }); }
      else if (k === 'fx') { const n = { slipup: 'slip', zzz: 'zzz', freeze: 'freeze', stun: 'stun' }[b]; if (n) this.count[n][a.team]++; }
    }
    sample() { const h = eight(), n = eight(); for (const u of this.s.units) if (u.alive) { h[u.team] += u.hp; n[u.team]++; } this.line.push(h.slice(0, this.n).map((v, t) => this.max0[t] ? +(v / this.max0[t]).toFixed(3) : 0)); return this.left = n; }
    tick() {
      for (const u of this.s.units) {
        const o = this.of(u); if (u.alive) { if (u.down > 0 || u.sleep > 0 || u.freeze > 0 || u.stun > 0) o.out += DT; if (u.sleep > 0) o.nap += DT; }
        if (u.x[7] > o.high && !(u.fly > 0) && !o.drop) o.high = u.x[7];
        if (!u.alive && !u.asleep && o.at && u.x[7] > -1) o.slid = Math.max(o.slid, Math.sqrt((u.x[6] - o.at[0]) ** 2 + (u.x[8] - o.at[1]) ** 2));
      }
      if (++this.step % 30) return; const n = this.sample(), all = sum(n);
      for (let t = 0; t < this.n; t++) { if (!n[t] && this.gone[t] === undefined) this.gone[t] = this.s.t; if (n[t] === 1 && !this.alone[t]) { const u = this.s.units.find(u => u.alive && u.team === t); this.alone[t] = { t: this.s.t, u: u.id, k: this.of(u).kos, against: all - 1 }; } }
    }
  }

  const spend = army => army.reduce((n, a) => n + byId[a[0]].cost, 0);
  // Who a fighter belongs to, in words: "Dana's intern", "Merger Craig", "Merger Jason's janitor".
  const owner = (N, bosses, team) => { if (team < 4) return N[team]; const b = bosses.find(b => b.team === team); return 'Merger ' + (b ? byId[b.id].name : 'boss'); };
  const belongs = (N, bosses, team, id, n = 1) => byId[id].secret && !byId[id].helper ? 'Merger ' + byId[id].name : `${owner(N, bosses, team)}'s ${some(n, id)}`;
  function summarise(rec, meta) {
    const s = rec.s, N = meta.names, S = N.length, seats = N.map((_, t) => t), all = [...rec.u.values()], ids = [...rec.u.keys()], w = s.over.winner === 'draw' ? DRAW : s.over.winner, T = rec.end;
    const group = t => { const m = {}; for (const o of all) if (o.team === t) { const e = m[o.id] = m[o.id] || { id: o.id, n: 0, extra: 0, spent: 0, dmg: 0, heal: 0, kos: 0, taken: 0, lost: 0 }; if (o.clone) e.extra++; else { e.n++; if (t < 4) e.spent += byId[o.id].cost; if (o.died !== null) e.lost++; } for (const k of ['dmg', 'heal', 'kos', 'taken']) e[k] += o[k]; } return Object.values(m).map(e => ({ ...e, dmg: Math.round(e.dmg), heal: Math.round(e.heal), taken: Math.round(e.taken), value: e.spent ? +((e.dmg + e.heal) / e.spent * 100).toFixed(1) : 0 })).sort((a, b) => b.dmg + b.heal - a.dmg - a.heal); };
    const types = seats.map(group), tot = k => types.map(l => l.reduce((n, e) => n + e[k], 0));
    const mergers = rec.bosses.map(b => { const o = rec.u.get(b.u), g = group(4 + b.by), lost = seats.map(t => rec.kos.filter(k => k.by && rec.u.get(k.by).team === 4 + b.by && rec.u.get(k.u).team === t).length); return { team: 4 + b.by, by: b.by, id: o.id, t: +b.t.toFixed(1), left: o.died === null ? null : +o.died.toFixed(1), end: o.by ? [rec.u.get(o.by).team, rec.u.get(o.by).id] : null, fell: o.died !== null && rec.kos.some(k => k.u === b.u && k.fall), dmg: g.reduce((n, e) => n + e.dmg, 0), lost }; });
    const hits = seats.map(t => Object.entries(rec.hits).filter(([k]) => k[0] === String(t)).map(([k, v]) => { const [, f, id] = k.split(' '); return [+f, id, Math.round(v)]; }).sort((a, b) => b[2] - a[2]).slice(0, 6));
    const R = { v: 3, round: meta.round, map: meta.map, budget: meta.budget, names: N, winner: w, t: +T.toFixed(1), timeout: !!s.timeout, armies: meta.armies, deals: meta.deals || [], seed: meta.seed, types, mergers, hits, line: rec.line, spent: meta.armies.map(spend), hired: meta.armies.map(a => a.length), hp: rec.line[rec.line.length - 1],
      gone: seats.map(t => rec.left[t] ? null : +(rec.gone[t] ?? T).toFixed(1)), dmg: tot('dmg'), heal: tot('heal'), kos: tot('kos'), out: seats.map(t => Math.round(all.reduce((n, o) => n + (o.team === t ? o.out : 0), 0))), count: rec.count };
    R.turn = w < S ? turning(R, rec, w) : null; R.why = seats.map(t => w < S && t !== w && R.hired[t] ? why(R, t) : []); R.moments = moments(R, rec, ids); return R;
  }

  // The four seconds in which the winner gained the most on whoever was doing best otherwise.
  function turning(R, rec, w) {
    const L = R.line, best = i => Math.max(...L[i].filter((_, t) => t !== w)), g = i => L[i][w] - best(i); let bi = 0, bd = -1; for (let i = 0; i + 1 < L.length; i++) { const j = Math.min(L.length - 1, i + 8), d = g(j) - g(i); if (d > bd) { bd = d; bi = i; } }
    const t0 = bi * .5, t1 = Math.min(R.t, t0 + 4), m = {}; for (const k of rec.kos) if (k.t >= t0 && k.t <= t1 + .01) { const o = rec.u.get(k.u); if (o.team !== w && o.team < 4) { const q = m[o.team] = m[o.team] || {}; q[o.id] = (q[o.id] || 0) + 1; } }
    const worth = q => Object.entries(q).reduce((n, [id, c]) => n + c * byId[id].cost, 0), hit = Object.entries(m).sort((a, b) => worth(b[1]) - worth(a[1]))[0];
    let ahead = 0, lead = -1; for (let i = 0; i <= bi; i++) if (g(i) < -.05) { ahead++; lead = L[i].indexOf(best(i)); }
    return { t: +Math.min(R.t, t0 + 2).toFixed(1), ahead: ahead > 2 ? lead : null, team: hit ? +hit[0] : null, lost: hit ? Object.entries(hit[1]).sort((a, b) => b[1] * byId[b[0]].cost - a[1] * byId[a[0]].cost).slice(0, 3).map(([id, n]) => count(n, id)) : [] };
  }
  // Play a battle to its end without showing it, to know when it turns. The same battle always turns at the same moment,
  // so phones can announce it as it happens and the server can pay by it. share: how far into the fight, 0 to 1.
  function outlook({ map, seed, armies, cast = armies.flat(), deals = [], win = null }) {
    const s = new root.Sim(map, seed, armies.length); for (const a of cast) s.add(...a); s.deals = deals; s.win = win; const rec = new Recorder(s); s.start(); let n = 0; while (!s.over && n++ < 9100) { s.step(); s.events.length = 0; }
    if (!s.over || s.over.winner === 'draw' || s.over.winner >= armies.length) return null; const w = s.over.winner, R = summarise(rec, { round: 0, map, budget: 0, names: armies.map(() => ''), armies, seed, deals }); return R.turn && { w, t: R.turn.t, end: R.t, share: R.turn.t / R.t };
  }
  const join = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  // Why seat l lost, strongest reasons first. Compared with the winner, except for who actually hurt them.
  function why(R, l) {
    const w = R.winner, N = R.names, S = N.length, W = N[w], L = N[l], out = [], add = (score, text) => out.push([score, text]), lt = R.types[l], wt = R.types[w], took = sum(R.hits[l].map(h => h[2])) || 1;
    const spare = R.budget - R.spent[l]; if (spare >= R.budget * .08) add(30 + spare / R.budget * 200, `${L} left ${money(spare)} in the bank. Unspent budget does not fight.`);
    const h = R.hits[l][0], from = {}; for (const x of R.hits[l]) from[x[0]] = (from[x[0]] || 0) + x[2];
    if (h && h[2] / took > .3) { const q = h[2] / took, e = h[0] < 4 && R.types[h[0]].find(e => e.id === h[1]); add(40 + q * 50, `${belongs(N, R.mergers, h[0], h[1], e ? e.n + e.extra : 1)} did ${pct(q)} of the damage to ${L}'s team${e && e.spent && e.spent < R.spent[h[0]] * q * .75 ? `, for ${pct(e.spent / R.spent[h[0]])} of ${N[h[0]]}'s money` : ''}.`); }
    if (S > 2) {
      const f = Object.entries(from).sort((a, b) => b[1] - a[1]); if (f.length > 1 && f[0][1] / took < .7) add(49, `${L} was fighting on two fronts. ${owner(N, R.mergers, +f[0][0])} did ${pct(f[0][1] / took)} of the damage and ${owner(N, R.mergers, +f[1][0])} did ${pct(f[1][1] / took)}.`);
      const out1 = R.gone.map((g, t) => [g ?? 1e9, t]).sort((a, b) => a[0] - b[0])[0]; if (out1[1] === l && out1[0] < R.t * .8) add(58, `${L} was the first company to close, after ${secs(out1[0])}. Drawing less attention early lets the others wear each other down.`);
    }
    const dud = lt.filter(e => e.spent >= R.spent[l] * .18).sort((a, b) => a.value - b.value)[0], best = lt.filter(e => e.spent).sort((a, b) => b.value - a.value)[0];
    if (dud && lt.length > 1 && dud !== best && dud.value < best.value * .5) add(45 + (1 - dud.value / best.value) * 40, `${L} spent ${money(dud.spent)} on ${count(dud.n, dud.id)} and got ${dud.dmg + dud.heal} points of work out of it. The ${some(best.n, best.id)} ${dud.value < 2 ? `got ${best.dmg + best.heal} for ${money(best.spent)}` : `did ${(best.value / dud.value).toFixed(1)} times as much per dollar`}.`);
    const melee = t => R.types[t].filter(e => !byId[e.id].shot).reduce((n, e) => n + e.spent, 0) / (R.spent[t] || 1), ml = melee(l), mw = melee(w);
    if (ml < .2 && mw > .3) add(60, `${L} hired almost nobody to stand in front. ${pct(1 - ml)} of the money went on people who throw things, and ${W} walked straight up to them.`);
    if (ml > .85 && mw < .5) add(52, `${L} brought ${pct(ml)} hand-to-hand people against a team that throws things, so they took damage the whole way across the room.`);
    if (R.out[l] > R.out[w] * 1.5 && R.out[l] > R.t * .5) { const c = R.count, k = [['zzz', 'people being put to sleep'], ['freeze', 'people being frozen by lawyers'], ['stun', 'people being flashed'], ['slip', 'people slipping on wet floors']].map(([n, s]) => [c[n][l], s]).sort((a, b) => b[0] - a[0])[0]; add(48 + Math.min(30, R.out[l] / 4), `${L}'s people spent a combined ${secs(R.out[l])} knocked down or switched off, against ${R.out[w]} for ${W}.` + (k[0] > 1 ? ` That includes ${k[0]} cases of ${k[1]}.` : '')); }
    if (R.count.fall[l] > 0) add(35 + R.count.fall[l] * 14, `${L} lost ${R.count.fall[l]} ${R.count.fall[l] === 1 ? 'person' : 'people'} over the edge of the roof. Hiring further from the ledge helps.`);
    const med = wt.find(e => e.id === 'mediator'); if (med && S === 2 && R.heal[w] > R.dmg[l] * .18 && R.heal[w] > 80) add(50, `${W}'s ${some(med.n, 'mediator')} healed back ${pct(R.heal[w] / R.dmg[l])} of everything ${L} dealt. Healers need to go first.`);
    if (R.hired[w] >= R.hired[l] * 1.6) add(38, `${L} was outnumbered ${R.hired[w]} to ${R.hired[l]}${S > 2 ? ` by ${W}` : ''}. A few cheap hires soak up attention that expensive ones can't spare.`);
    for (const m of R.mergers) if (m.by === l && m.lost[l] > Math.max(0, ...m.lost.filter((_, t) => t !== l))) add(82, `${L} signed the merger, and it backfired: Merger ${byId[m.id].name} let ${m.lost[l]} of ${L}'s own people go.`);
    if (R.timeout) add(80, `Time ran out. ${W} had ${pct(R.hp[w])} of their health left against ${pct(R.hp[l])}.`);
    if (R.hp[w] < .15 && S === 2) add(44, `It was close: ${W} finished with ${pct(R.hp[w])} of their health.`);
    if (!out.length) add(1, `${W}'s team simply did more: ${R.dmg[w].toLocaleString('en-US')} damage against ${R.dmg[l].toLocaleString('en-US')}.`);
    return out.sort((a, b) => b[0] - a[0]).slice(0, S > 2 ? 2 : 3).map(a => a[1]);
  }

  // Things worth telling somebody about. Each has a rarity score, and the best few make the page.
  function moments(R, rec, ids) {
    const N = R.names, S = N.length, out = [], add = (score, id, team, title, text) => out.push({ score, id, team, title, text, round: R.round }), who = o => belongs(N, R.mergers, o.team, o.id), all = ids.map(i => [i, rec.u.get(i)]), staff = all.filter(([, o]) => o.team < 4), pick = a => a[(R.round * 7 + Math.round(R.t * 10)) % a.length], U = i => rec.u.get(i);
    for (const m of R.mergers) {
      const nm = 'Merger ' + byId[m.id].name, l = m.lost.map((n, t) => [n, t]).filter(a => a[0]).sort((a, b) => b[0] - a[0]).map(([n, t]) => `${n} of ${N[t]}'s people`), own = m.lost[m.by] > Math.max(0, ...m.lost.filter((_, t) => t !== m.by));
      add(own ? 120 : 100, m.id, m.team, own ? 'That backfired' : 'Corporate merger', `${N[m.by]} signed the papers ${secs(m.t)} in, and ${nm} came through the ceiling. ${l.length ? `${nm} let ${join(l)} go.` : `${nm} let nobody go at all.`}${m.left !== null ? ` ${nm} lasted ${secs(m.left - m.t)}${m.fell ? ' and then went off the roof' : m.end ? `, until ${belongs(N, R.mergers, m.end[0], m.end[1])} ended the talks` : ''}.` : ''}`);
    }
    for (const k of rec.kos) if (k.fall && U(k.u).team < 4) { const o = U(k.u); add(70, o.id, o.team, 'Left the building', `${who(o)} went off the roof ${secs(k.t)} in${k.by ? `, with help from ${who(U(k.by))}` : ', entirely unassisted'}.`); }
    const fl = staff.filter(([, o]) => o.fired).sort((a, b) => b[1].high - a[1].high)[0]; if (fl) add(40 + fl[1].high * 4, fl[1].id, fl[1].team, 'Fast-tracked upwards', `${who(fl[1])} was fired and peaked at ${fl[1].high.toFixed(1)} metres. ${pick(['HR calls this an exit interview.', 'The highest anybody has risen at this company.', 'The ceiling was not consulted.'])}`);
    const hi = staff.filter(([, o]) => !o.fired).sort((a, b) => b[1].high - a[1].high)[0]; if (hi && hi[1].high > 3) add(35 + hi[1].high * 5, hi[1].id, hi[1].team, 'Brief career high', `${who(hi[1])} got ${hi[1].high.toFixed(1)} metres off the carpet. The landing is under review.`);
    const sl = staff.filter(([, o]) => o.slid > 3).sort((a, b) => b[1].slid - a[1].slid)[0]; if (sl) add(30 + sl[1].slid * 6, sl[1].id, sl[1].team, 'Longest commute', `After being let go, ${who(sl[1])} travelled another ${sl[1].slid.toFixed(1)} metres${sl[1].by ? `, courtesy of ${who(U(sl[1].by))}` : ''}.`);
    const nap = staff.slice().sort((a, b) => b[1].nap - a[1].nap)[0]; if (nap && nap[1].nap > 2) add(34 + nap[1].nap * 6, nap[1].id, nap[1].team, 'Rested and ready', `${who(nap[1])} slept through ${secs(nap[1].nap)} of the fight during a presentation. ${pick(['Honestly, fair.', 'There were 94 slides.', 'It could have been an email.'])}`);
    const quick = staff.filter(([, o]) => o.died !== null && !o.clone).sort((a, b) => a[1].died - b[1].died)[0]; if (quick) { const o = quick[1], c = byId[o.id].cost; add(26 + c / 40 + Math.max(0, 6 - o.died) * 4, o.id, o.team, 'Shortest employment', `${who(o)} cost ${money(c)} and lasted ${secs(o.died)}${o.dmg < 1 ? ' without touching anyone' : ''}. That is ${money(c / Math.max(1, o.died))} a second.`); }
    const idle = staff.filter(([, o]) => !o.clone && o.dmg + o.heal < 1 && (o.died ?? R.t) > 6).sort((a, b) => byId[b[1].id].cost - byId[a[1].id].cost)[0]; if (idle) add(38 + byId[idle[1].id].cost / 40, idle[1].id, idle[1].team, 'Quiet quitting', `${who(idle[1])} was there for ${secs(idle[1].died ?? R.t)} and contributed exactly nothing.`);
    const by = {}; for (const k of rec.kos) if (k.by) (by[k.by] = by[k.by] || []).push(k.t); let best = null; for (const id in by) { const t = by[id]; for (let i = 0; i < t.length; i++) { let n = 1; while (i + n < t.length && t[i + n] - t[i] <= 2.5) n++; if (!best || n > best.n) best = { n, id: +id }; } }
    if (best && best.n >= 3) { const o = U(best.id); add(40 + best.n * 9, o.id, o.team, 'Mass layoffs', `${who(o)} let ${best.n} people go in under three seconds.`); }
    for (let t = 0; t < S; t++) { const q = rec.alone[t]; if (!q) continue; const o = U(q.u), k = o.kos - q.k; if (R.winner === t && q.against >= 2) add(95, o.id, t, 'One-person department', `${who(o)} was the last one standing against ${q.against}, and won.`); else if (k >= 2) add(50 + k * 8, o.id, t, 'Last one in the office', `Alone against ${q.against}, ${who(o)} still let ${k} more people go.`); }
    let top = null; for (const k of rec.kos) if (k.by && U(k.by).team < 4) { const a = U(k.by), v = U(k.u), r = byId[v.id].cost / byId[a.id].cost; if (!top || r > top.r) top = { r, a, v }; } if (top && top.r >= 5) add(38 + top.r * 2, top.a.id, top.a.team, 'Managing upwards', `${who(top.a)}, on ${money(byId[top.a.id].cost)}, took out ${who(top.v)}, on ${money(byId[top.v.id].cost)}.`);
    const has = id => R.types.findIndex(l => l.some(e => e.id === id)), slips = sum(R.count.slip), jan = has('janitor'); if (slips >= 3 && jan >= 0) add(30 + slips * 5, 'janitor', jan, 'There was a sign', `${slips} people slipped on wet floors this round.`);
    const bl = sum(R.count.block), bk = has('compliance'); if (bl >= 8 && bk >= 0) add(28 + bl, 'compliance', bk, 'Read the handbook', `Policy binders stopped ${bl} flying objects.`);
    return out.sort((a, b) => b.score - a.score).slice(0, 6);
  }

  // ---- replays: the same engine, asked "what if"
  function play(R, armies, seed) { const s = new root.Sim(R.map, seed, armies.length); for (const a of armies.flat()) s.add(...a); s.deals = R.deals; s.start(); let n = 0; while (!s.over && n++ < 9100) { s.step(); s.events.length = 0; } const h = armies.map(() => 0); for (const u of s.units) if (u.alive && !u.clone && u.team < 4) h[u.team] += u.hp / u.max * u.T.cost; return { w: s.over ? s.over.winner : 'draw', h }; }
  const seedAt = (R, i) => i ? (R.seed + i * 7919) % 2000000011 : R.seed;
  // Same teams again on other dice, then for each loser: their weakest hire swapped for others at the same price.
  // With three or four players the fights are bigger, so fewer swaps and fewer replays are tried.
  function* whatIf(R) {
    const S = R.names.length, seeds = S > 2 ? 3 : 5, res = { again: R.names.map(() => 0), draws: 0, of: seeds, tried: 0, swaps: R.names.map(() => null) };
    for (let i = 0; i < seeds; i++) { const w = play(R, R.armies, seedAt(R, i)).w; if (w === 'draw') res.draws++; else res.again[w]++; yield; }
    if (R.winner >= S) return res; const pool = UNITS.filter(u => !u.secret), some = S > 2 ? pool.filter((_, i) => i % 3 === R.round % 3) : pool;
    for (let l = 0; l < S; l++) {
      if (l === R.winner || !R.hired[l]) continue; const mine = R.armies[l], groups = R.types[l].filter(e => e.spent), big = groups.filter(e => e.spent >= R.spent[l] * .18), out = (big.length ? big : groups).slice().sort((a, b) => a.value - b.value)[0]; if (!out) continue;
      const stay = mine.filter(a => a[0] !== out.id), spots = mine.filter(a => a[0] === out.id).map(a => [a[2], a[3]]), cash = R.budget - spend(stay), m = MAPS[R.map], Q = root.DATA.zone(S, l, R.round), cap = root.DATA.VERSUS.max[S], margin = g => g.h[l] - Math.max(...g.h.filter((_, t) => t !== l)), put = t => R.armies.map((a, i) => i === l ? t : a);
      const team = U => { // same places first, then fill in around them
        const n = Math.min(Math.floor(cash / U.cost), cap - stay.length), got = stay.map(a => a.slice()), cand = spots.slice(); for (let r = 1; r < 9; r++) for (const [x, z] of spots) for (let k = 0; k < 6; k++) cand.push([+(x + root.TRIG.cos(k * 1.047) * r * 1.2).toFixed(2), +(z + root.TRIG.sin(k * 1.047) * r * 1.2).toFixed(2)]); let c = 0;
        for (const [x, z] of cand) { if (c >= n) break; if (!root.DATA.inZone(Q, x, z, 1.2) || Math.abs(x) > m.w / 2 - .5 * U.scale || Math.abs(z) > m.d / 2 - .5 * U.scale || m.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + .3 * U.scale && Math.abs(z - b.z) < b.d / 2 + .3 * U.scale) || got.some(g => Math.sqrt((g[2] - x) ** 2 + (g[3] - z) ** 2) < .36 * (U.scale + byId[g[0]].scale))) continue; got.push([U.id, l, x, z]); c++; } return [got, c]; };
      const tries = []; for (const U of some) { if (U.id === out.id || U.cost > cash) continue; const [t, n] = team(U); if (!n) continue; const g = play(R, put(t), R.seed); res.tried++; tries.push({ id: U.id, n, t, wins: g.w === l ? 1 : 0, margin: margin(g) }); yield; }
      const rank = (a, b) => b.wins - a.wins || b.margin - a.margin, top = tries.sort(rank).slice(0, S > 2 ? 2 : 3); for (const c of top) for (let i = 1; i < seeds; i++) { if (play(R, put(c.t), seedAt(R, i)).w === l) c.wins++; yield; }
      top.sort(rank); { const tie = top.length && top.filter(c => c.wins === top[0].wins).length; for (let i = R.round % (tie || 1); i > 0; i--) top.splice(tie - 1, 0, top.shift()); } // equally good answers take turns, so the advice varies
      const good = c => c && c.wins > seeds / 2 && c.wins > res.again[l]; if (good(top[0])) { res.swaps[l] = { from: out.id, fromN: out.n, to: top[0].id, n: top[0].n, wins: top[0].wins }; if (good(top[1])) res.swaps[l].also = { to: top[1].id, n: top[1].n, wins: top[1].wins }; }
    }
    return res;
  }
  const HINTS = {
    craig: 'Craig adapts to whatever hits hardest, so a mixed team does better.', reed: 'Reid kicks a ball that bounces from one person to the next, so spread out.', jason: 'Jason keeps hiring helpers. Early is cheaper than late.', kyler: 'Kyler builds ten robots if you let him. They all switch off when he goes down, so go for him first.', farmbot: 'Farm robots switch off when Kyler goes down, so go for him, not them.', // true of the engine, so check sim.js before changing a number
    mailroom: 'Compliance officers stop about seven in ten shots that come from the front.', caller: 'Compliance officers stop about seven in ten shots that come from the front.', rainmaker: 'Cash is a lot of small shots, and a compliance officer blocks about seven in ten of them.', designer: 'Compliance officers block most swatches. So does standing behind one.',
    consultant: 'Only people within about five metres of a consultant fall asleep, so shoot from further out.', influencer: 'The ring light reaches about five metres. Throwers outrange it.', senior: 'Rubber ducks hurt everyone in a two metre circle. Spread people out.', cmo: 'T-shirts hurt everyone in a two metre circle. Spread people out.', mediator: 'Mediators stand at the back. An exec assistant leaps straight to them.',
    hrdirector: 'Pink slips only eject people who are already hurt. A mediator keeps yours above the line.', ceo: 'The CEO is slow. Throwers get a lot of shots in on the walk over.', chairman: 'Chairs fly through a whole row. Do not line people up.', lawyer: 'Lawyers freeze one person at a time. Lots of cheap hires waste their letters.', closer: 'The closer sends people flying. Keep away from ledges and use numbers.', tenx: '10x engineers get stronger the longer they live, because they fork. Hit them early.', cfo: 'The axe hits everyone in reach. Throwers never have to be in reach.', compliance: 'Binders only block from the front. Bugs and wet floors ignore them.', janitor: 'Wet floors only trip people who walk on them. Throwers stay dry.' };

  // Notes for one player over the whole match.
  function notes(rounds, t) {
    const N = rounds[0].names, all = {}, foe = {}, tips = []; for (const R of rounds) { for (const e of R.types[t]) { const a = all[e.id] = all[e.id] || { id: e.id, n: 0, spent: 0, work: 0, kos: 0 }; a.n += e.n; a.spent += e.spent; a.work += e.dmg + e.heal; a.kos += e.kos; } for (const [f, id, d] of R.hits[t]) { const k = f + ' ' + id; (foe[k] = foe[k] || { f, id, d: 0, R }).d += d; } }
    const v = Object.values(all).filter(a => a.spent).map(a => ({ ...a, value: a.work / a.spent * 100 })).sort((a, b) => b.value - a.value), avg = v.reduce((n, a) => n + a.work, 0) / v.reduce((n, a) => n + a.spent, 0) * 100, best = v.find(a => a.n > 1 || v.length < 3) || v[0], worst = v.filter(a => a.spent > 0).slice(-1)[0];
    const swaps = rounds.filter(R => R.what && R.what.swaps[t]); if (swaps.length) { const R = swaps.sort((a, b) => b.what.swaps[t].wins - a.what.swaps[t].wins)[0], s = R.what.swaps[t]; tips.push(`In round ${R.round + 1}, swapping ${count(s.fromN, s.from)} for ${count(s.n, s.to)} won ${s.wins} of ${R.what.of} replays.`); }
    if (best && best.value > avg * 1.15) tips.push(`Hire more ${some(2, best.id)}. They did ${(best.value / avg).toFixed(1)} times your average work per dollar.`);
    if (worst && best !== worst && worst.value < avg * .6) tips.push(`Think twice about ${some(2, worst.id)}. ${money(worst.spent)} went on them for ${pct(worst.value / avg)} of your average return.`);
    const spare = rounds.reduce((n, R) => n + Math.max(0, R.budget - R.spent[t]), 0), tot = rounds.reduce((n, R) => n + R.budget, 0); if (spare > tot * .06) tips.push(`Spend it all. ${money(spare)} of your budget never got hired.`);
    const foes = Object.values(foe).sort((a, b) => b.d - a.d), f = foes.find(x => HINTS[x.id]); if (f) tips.push(`${byId[f.id].secret && !byId[f.id].helper ? 'Merger ' + byId[f.id].name : belongs(N, f.R.mergers, f.f, f.id, 2)} hurt you ${f === foes[0] ? 'the most' : 'a lot'}. ${HINTS[f.id]}`);
    return { best, worst: worst === best ? null : worst, avg, tips: tips.slice(0, 4) };
  }
  root.Recorder = Recorder; root.Report = { outlook, belongs, owner, summarise, whatIf, notes, some, count, a1, money, pct, secs, join };
})(typeof window !== 'undefined' ? window : globalThis);
