// Hostile Takeover: what happened in a battle, and why. No drawing here: it also runs in the what-if worker and in Node.
// Recorder watches a Sim. summarise() turns the recording into plain data. match() adds up the rounds of a match.
// Everything said about a battle is counted from the recording or from replays; nothing is guessed.
(function (root) {
  const { byId, UNITS, MAPS } = root.DATA, DT = 1 / 60;
  const low = n => /^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n; // keeps HR, CEO, QA and 10x as they are
  const some = (n, id) => { const N = low(byId[id].name.replace(/^The /, '')); return n === 1 ? N : N.endsWith('man') ? N.slice(0, -2) + 'en' : N + 's'; };
  const count = (n, id) => `${n} ${some(n, id)}`, a1 = id => { const s = some(1, id); return (/^([aeioAEIO]|HR)/.test(s) ? 'an ' : 'a ') + s; };
  const pct = x => Math.round(x * 100) + '%', secs = t => { const n = Math.round(t); return n === 1 ? '1 second' : n + ' seconds'; }, money = n => '$' + Math.round(n).toLocaleString('en-US');

  class Recorder {
    constructor(sim) { this.s = sim; sim.rec = this; this.u = new Map(); this.kos = []; this.line = []; this.n = 0; this.marks = []; this.count = { slip: [0, 0], zzz: [0, 0], freeze: [0, 0], stun: [0, 0], block: [0, 0], fired: [0, 0], fall: [0, 0] }; this.max0 = [0, 0]; this.alone = [null, null]; for (const u of sim.units) { this.of(u); this.max0[u.team] += u.max; } this.sample(); }
    of(u) { let o = this.u.get(u.id); if (!o) this.u.set(u.id, o = { id: u.T.id, team: u.team, clone: !!u.clone, born: this.s.t, dmg: 0, heal: 0, kos: 0, taken: 0, died: null, by: null, out: 0, nap: 0, high: 0, slid: 0 }); return o; }
    hurt(v, amt, src) { this.of(v).taken += amt; if (src && src.team !== v.team) this.of(src).dmg += amt; if (src) { const k = src.team + src.T.id; const m = this.from = this.from || {}; m[k] = (m[k] || 0) + amt; } }
    heal(amt, src) { this.of(src).heal += amt; }
    event(k, a, b, c) {
      if (k === 'ko') { const o = this.of(a); o.died = this.s.t; o.at = [a.x[6], a.x[8]]; const f = b && b.team !== a.team ? this.of(b) : null; if (f) { f.kos++; o.by = b.T.id; } if (c === 'fall') this.count.fall[a.team]++; this.kos.push({ t: this.s.t, u: a.id, by: f ? b.id : 0, fall: c === 'fall' }); }
      else if (k === 'fired') { this.count.fired[a.team]++; this.of(a).fired = true; }
      else if (k === 'block') { if (b) this.count.block[b.team]++; }
      else if (k === 'fx') { const n = { slipup: 'slip', zzz: 'zzz', freeze: 'freeze', stun: 'stun' }[b]; if (n) this.count[n][a.team]++; }
    }
    sample() { const h = [0, 0], n = [0, 0]; for (const u of this.s.units) if (u.alive) { h[u.team] += u.hp; n[u.team]++; } this.line.push([+(h[0] / this.max0[0]).toFixed(3), +(h[1] / this.max0[1]).toFixed(3), n[0], n[1]]); return n; }
    tick() {
      for (const u of this.s.units) {
        const o = this.of(u); if (u.alive) { if (u.down > 0 || u.sleep > 0 || u.freeze > 0 || u.stun > 0) o.out += DT; if (u.sleep > 0) o.nap += DT; }
        if (u.x[7] > o.high && !(u.fly > 0)) o.high = u.x[7];
        if (!u.alive && !u.asleep && o.at && u.x[7] > -1) o.slid = Math.max(o.slid, Math.sqrt((u.x[6] - o.at[0]) ** 2 + (u.x[8] - o.at[1]) ** 2));
      }
      if (++this.n % 30 === 0) { const n = this.sample(); for (const t of [0, 1]) if (n[t] === 1 && !this.alone[t]) { const u = this.s.units.find(u => u.alive && u.team === t); this.alone[t] = { t: this.s.t, u: u.id, k: this.of(u).kos, against: n[1 - t] }; } }
    }
  }

  const spend = army => army.reduce((n, a) => n + byId[a[0]].cost, 0);
  function summarise(rec, meta) {
    const s = rec.s, N = meta.names, all = [...rec.u.values()], ids = [...rec.u.keys()], w = s.over.winner === 'draw' ? 2 : s.over.winner; rec.sample();
    const types = [0, 1].map(t => { const m = {}; for (const o of all) if (o.team === t) { const e = m[o.id] = m[o.id] || { id: o.id, n: 0, extra: 0, spent: 0, dmg: 0, heal: 0, kos: 0, taken: 0, lost: 0, life: 0 }; if (o.clone) e.extra++; else { e.n++; e.spent += byId[o.id].cost; if (o.died !== null) e.lost++; e.life += (o.died ?? s.t) - o.born; } e.dmg += o.dmg; e.heal += o.heal; e.kos += o.kos; e.taken += o.taken; } return Object.values(m).map(e => ({ ...e, dmg: Math.round(e.dmg), heal: Math.round(e.heal), taken: Math.round(e.taken), life: e.n ? +(e.life / e.n).toFixed(1) : 0, value: e.spent ? +((e.dmg + e.heal) / e.spent * 100).toFixed(1) : 0 })).sort((a, b) => b.dmg + b.heal - a.dmg - a.heal); });
    const sum = (t, k) => types[t].reduce((n, e) => n + e[k], 0), last = rec.line[rec.line.length - 1];
    const R = { round: meta.round, map: meta.map, budget: meta.budget, names: N, winner: w, t: +s.t.toFixed(1), timeout: !!s.timeout, armies: meta.armies, seed: meta.seed, types, line: rec.line, spent: [0, 1].map(t => spend(meta.armies[t])), hired: [0, 1].map(t => meta.armies[t].length), left: [last[2], last[3]], hp: [last[0], last[1]],
      dmg: [sum(0, 'dmg'), sum(1, 'dmg')], heal: [sum(0, 'heal'), sum(1, 'heal')], kos: [sum(0, 'kos'), sum(1, 'kos')], out: [0, 1].map(t => Math.round(all.reduce((n, o) => n + (o.team === t ? o.out : 0), 0))), count: rec.count };
    R.turn = w < 2 ? turning(R, rec, w) : null; R.why = w < 2 ? why(R, rec) : []; R.moments = moments(R, rec, ids); return R;
  }

  // The four seconds in which the winner gained the most.
  function turning(R, rec, w) {
    const L = R.line, g = i => (L[i][0] - L[i][1]) * (w ? -1 : 1); let bi = 0, bd = -1; for (let i = 0; i + 1 < L.length; i++) { const j = Math.min(L.length - 1, i + 8), d = g(j) - g(i); if (d > bd) { bd = d; bi = i; } }
    const t0 = bi * .5, t1 = Math.min(R.t, t0 + 4), m = {}; for (const k of rec.kos) if (k.t >= t0 && k.t <= t1 + .01) { const o = rec.u.get(k.u); if (o.team !== w) m[o.id] = (m[o.id] || 0) + 1; }
    const list = Object.entries(m).sort((a, b) => b[1] * byId[b[0]].cost - a[1] * byId[a[0]].cost).slice(0, 3).map(([id, n]) => count(n, id)); let ahead = 0; for (let i = 0; i <= bi; i++) if (g(i) < -.05) ahead++;
    return { t: +(t0 + 2).toFixed(1), behind: ahead > 2, lost: list };
  }
  const join = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  function why(R, rec) {
    const w = R.winner, l = 1 - w, W = R.names[w], L = R.names[l], out = [], add = (score, text) => out.push([score, text]), lt = R.types[l], wt = R.types[w];
    const spare = R.budget - R.spent[l]; if (spare >= R.budget * .08) add(30 + spare / R.budget * 200, `${L} left ${money(spare)} in the bank. Unspent budget does not fight.`);
    const hurtBy = wt.filter(e => e.dmg).map(e => [e, e.dmg / (R.dmg[w] || 1)]), top = hurtBy[0];
    if (top && top[1] > .3) add(40 + top[1] * 50, `${W}'s ${some(top[0].n + top[0].extra, top[0].id)} did ${pct(top[1])} of the damage to ${L}'s team${top[0].spent && top[0].spent < R.spent[w] * top[1] * .75 ? `, for ${pct(top[0].spent / R.spent[w])} of the money` : ''}.`);
    const dud = lt.filter(e => e.spent >= R.spent[l] * .18).sort((a, b) => a.value - b.value)[0], best = lt.filter(e => e.spent).sort((a, b) => b.value - a.value)[0];
    if (dud && lt.length > 1 && dud !== best && dud.value < best.value * .5) add(45 + (1 - dud.value / best.value) * 40, `${L} spent ${money(dud.spent)} on ${count(dud.n, dud.id)} and got ${dud.dmg + dud.heal} points of work out of it. The ${some(best.n, best.id)} ${dud.value < 2 ? `got ${best.dmg + best.heal} for ${money(best.spent)}` : `did ${(best.value / dud.value).toFixed(1)} times as much per dollar`}.`);
    const melee = t => R.types[t].filter(e => !byId[e.id].shot).reduce((n, e) => n + e.spent, 0) / R.spent[t], ml = melee(l), mw = melee(w);
    if (ml < .2 && mw > .3) add(60, `${L} hired almost nobody to stand in front. ${pct(1 - ml)} of the money went on people who throw things, and ${W} walked straight up to them.`);
    if (ml > .85 && mw < .5) add(52, `${L} brought ${pct(ml)} hand-to-hand people against a team that throws things, so they took damage the whole way across the room.`);
    if (R.out[l] > R.out[w] * 1.5 && R.out[l] > R.t * .5) { const c = R.count, k = [['zzz', 'put to sleep'], ['freeze', 'frozen by lawyers'], ['stun', 'flashed'], ['slip', 'slipped on wet floors']].map(([n, s]) => [c[n][l], s]).sort((a, b) => b[0] - a[0])[0]; add(48 + Math.min(30, R.out[l] / 4), `${L}'s people spent a combined ${secs(R.out[l])} knocked down or switched off, against ${R.out[w]} for ${W}.` + (k[0] > 1 ? ` ${k[0]} of those were people being ${k[1]}.`.replace('being slipped', 'having slipped') : '')); }
    if (R.count.fall[l] > 0) add(35 + R.count.fall[l] * 14, `${L} lost ${R.count.fall[l]} ${R.count.fall[l] === 1 ? 'person' : 'people'} over the edge of the roof. Hiring further from the ledge helps.`);
    if (R.heal[w] > R.dmg[l] * .18 && R.heal[w] > 80) add(50, `${W}'s ${some(wt.filter(e => e.id === 'mediator').reduce((n, e) => n + e.n, 0) || 2, 'mediator')} healed back ${pct(R.heal[w] / R.dmg[l])} of everything ${L} dealt. Healers need to go first.`);
    if (R.hired[w] >= R.hired[l] * 1.6) add(38, `${L} was outnumbered ${R.hired[w]} to ${R.hired[l]}. A few cheap hires soak up attention that expensive ones can't spare.`);
    if (R.timeout) add(80, `Time ran out. ${W} had ${pct(R.hp[w])} of their health left against ${pct(R.hp[l])}.`);
    if (R.hp[w] < .15) add(44, `It was close: ${W} finished with ${pct(R.hp[w])} of their health.`);
    if (!out.length) add(1, `${W}'s team simply did more: ${R.dmg[w].toLocaleString('en-US')} damage against ${R.dmg[l].toLocaleString('en-US')}.`);
    return out.sort((a, b) => b[0] - a[0]).slice(0, 3).map(a => a[1]);
  }

  // Things worth telling somebody about. Each has a rarity score, and the best few make the page.
  function moments(R, rec, ids) {
    const N = R.names, out = [], add = (score, id, team, title, text) => out.push({ score, id, team, title, text, round: R.round }), who = o => `${N[o.team]}'s ${some(1, o.id)}`, all = ids.map(i => [i, rec.u.get(i)]), pick = a => a[(R.round * 7 + Math.round(R.t * 10)) % a.length];
    for (const k of rec.kos) if (k.fall) { const o = rec.u.get(k.u); add(70, o.id, o.team, 'Left the building', `${who(o)} went off the roof ${secs(k.t)} in${k.by ? `, with help from ${who(rec.u.get(k.by))}` : ', entirely unassisted'}.`); }
    const fl = all.filter(([, o]) => o.fired).sort((a, b) => b[1].high - a[1].high)[0]; if (fl) add(40 + fl[1].high * 4, fl[1].id, fl[1].team, 'Fast-tracked upwards', `${who(fl[1])} was fired and peaked at ${fl[1].high.toFixed(1)} metres. ${pick(['HR calls this an exit interview.', 'The highest anybody has risen at this company.', 'The ceiling was not consulted.'])}`);
    const hi = all.filter(([, o]) => !o.fired).sort((a, b) => b[1].high - a[1].high)[0]; if (hi && hi[1].high > 3) add(35 + hi[1].high * 5, hi[1].id, hi[1].team, 'Brief career high', `${who(hi[1])} got ${hi[1].high.toFixed(1)} metres off the carpet. The landing is under review.`);
    const sl = all.filter(([, o]) => o.slid > 3).sort((a, b) => b[1].slid - a[1].slid)[0]; if (sl) add(30 + sl[1].slid * 6, sl[1].id, sl[1].team, 'Longest commute', `After being let go, ${who(sl[1])} travelled another ${sl[1].slid.toFixed(1)} metres${sl[1].by ? `, courtesy of ${a1(sl[1].by)}` : ''}.`);
    const nap = all.sort((a, b) => b[1].nap - a[1].nap)[0]; if (nap && nap[1].nap > 2) add(34 + nap[1].nap * 6, nap[1].id, nap[1].team, 'Rested and ready', `${who(nap[1])} slept through ${secs(nap[1].nap)} of the fight during a presentation. ${pick(['Honestly, fair.', 'There were 94 slides.', 'It could have been an email.'])}`);
    const quick = all.filter(([, o]) => o.died !== null && !o.clone).sort((a, b) => a[1].died - b[1].died)[0]; if (quick) { const o = quick[1], c = byId[o.id].cost; add(26 + c / 40 + Math.max(0, 6 - o.died) * 4, o.id, o.team, 'Shortest employment', `${who(o)} cost ${money(c)} and lasted ${secs(o.died)}${o.dmg < 1 ? ' without touching anyone' : ''}. That is ${money(c / Math.max(1, o.died))} a second.`); }
    const idle = all.filter(([, o]) => !o.clone && o.dmg + o.heal < 1 && (o.died ?? R.t) > 6).sort((a, b) => byId[b[1].id].cost - byId[a[1].id].cost)[0]; if (idle) add(38 + byId[idle[1].id].cost / 40, idle[1].id, idle[1].team, 'Quiet quitting', `${who(idle[1])} was there for ${secs(idle[1].died ?? R.t)} and contributed exactly nothing.`);
    const by = {}; for (const k of rec.kos) if (k.by) (by[k.by] = by[k.by] || []).push(k.t); let best = null; for (const id in by) { const t = by[id]; for (let i = 0; i < t.length; i++) { let n = 1; while (i + n < t.length && t[i + n] - t[i] <= 2.5) n++; if (!best || n > best.n) best = { n, id: +id, t: t[i] }; } }
    if (best && best.n >= 3) { const o = rec.u.get(best.id); add(40 + best.n * 9, o.id, o.team, 'Mass layoffs', `${who(o)} let ${best.n} people go in under three seconds.`); }
    for (const t of [0, 1]) { const q = rec.alone[t]; if (!q) continue; const o = rec.u.get(q.u), k = o.kos - q.k; if (R.winner === t && q.against >= 2) add(95, o.id, t, 'One-person department', `${who(o)} was the last one standing against ${q.against}, and won.`); else if (k >= 2) add(50 + k * 8, o.id, t, 'Last one in the office', `Alone against ${q.against}, ${who(o)} still let ${k} more people go.`); }
    const up = {}; for (const k of rec.kos) if (k.by) { const a = rec.u.get(k.by), v = rec.u.get(k.u), r = byId[v.id].cost / byId[a.id].cost; if (!up.r || r > up.r) { up.r = r; up.a = a; up.v = v; } } if (up.r >= 5) add(38 + up.r * 2, up.a.id, up.a.team, 'Managing upwards', `${who(up.a)}, on ${money(byId[up.a.id].cost)}, took out ${who(up.v)}, on ${money(byId[up.v.id].cost)}.`);
    const slips = R.count.slip[0] + R.count.slip[1]; if (slips >= 3) add(30 + slips * 5, 'janitor', R.count.slip[0] > R.count.slip[1] ? 1 : 0, 'There was a sign', `${slips} people slipped on wet floors this round.`);
    const bl = R.count.block[0] + R.count.block[1]; if (bl >= 8) add(28 + bl, 'compliance', R.count.block[0] > R.count.block[1] ? 0 : 1, 'Read the handbook', `Policy binders stopped ${bl} flying objects.`);
    return out.sort((a, b) => b.score - a.score).slice(0, 6);
  }

  // ---- replays: the same engine, asked "what if"
  function play(map, armies, seed) { const s = new root.Sim(map, seed); for (const a of armies[0].concat(armies[1])) s.add(...a); s.start(); let n = 0; while (!s.over && n++ < 9100) { s.step(); s.events.length = 0; } const h = [0, 0]; for (const u of s.units) if (u.alive && !u.clone) h[u.team] += u.hp / u.max * u.T.cost; return { w: s.over ? s.over.winner : 'draw', h }; }
  const SEEDS = 5, seedAt = (R, i) => i ? (R.seed + i * 7919) % 2000000011 : R.seed;
  function* whatIf(R) {
    const again = [0, 0, 0]; for (let i = 0; i < SEEDS; i++) { const w = play(R.map, R.armies, seedAt(R, i)).w; again[w === 'draw' ? 2 : w]++; yield; } const res = { again, of: SEEDS, swap: null, tried: 0 }; if (R.winner > 1) return res;
    const l = 1 - R.winner, mine = R.armies[l], groups = R.types[l].filter(e => e.spent), big = groups.filter(e => e.spent >= R.spent[l] * .18), out = (big.length ? big : groups).slice().sort((a, b) => a.value - b.value)[0]; if (!out) return res;
    const stay = mine.filter(a => a[0] !== out.id), spots = mine.filter(a => a[0] === out.id).map(a => [a[2], a[3]]), cash = R.budget - spend(stay), m = MAPS[R.map];
    const team = U => { // same places first, then fill in around them
      const n = Math.min(Math.floor(cash / U.cost), 60 - stay.length), got = stay.map(a => a.slice()), side = l ? -1 : 1, cand = spots.slice(); for (let r = 1; r < 9; r++) for (const [x, z] of spots) for (let k = 0; k < 6; k++) cand.push([+(x + root.TRIG.cos(k * 1.047) * r * 1.2).toFixed(2), +(z + root.TRIG.sin(k * 1.047) * r * 1.2).toFixed(2)]); let c = 0;
      for (const [x, z] of cand) { if (c >= n) break; if (Math.abs(x) > m.w / 2 - .5 * U.scale || z * side < 1.2 || z * side > m.d / 2 - .5 * U.scale || m.boxes.some(b => Math.abs(x - b.x) < b.w / 2 + .3 * U.scale && Math.abs(z - b.z) < b.d / 2 + .3 * U.scale) || got.some(g => Math.sqrt((g[2] - x) ** 2 + (g[3] - z) ** 2) < .36 * (U.scale + byId[g[0]].scale))) continue; got.push([U.id, l, x, z]); c++; } return [got, c]; };
    const tries = []; for (const U of UNITS) { if (U.secret || U.id === out.id || U.cost > cash) continue; const [t, n] = team(U); if (!n) continue; const g = play(R.map, l ? [R.armies[0], t] : [t, R.armies[1]], R.seed); res.tried++; tries.push({ id: U.id, n, t, wins: g.w === l ? 1 : 0, margin: g.h[l] - g.h[1 - l] }); yield; }
    tries.sort((a, b) => b.wins - a.wins || b.margin - a.margin); const top = tries.slice(0, 3); for (const c of top) for (let i = 1; i < SEEDS; i++) { const g = play(R.map, l ? [R.armies[0], c.t] : [c.t, R.armies[1]], seedAt(R, i)); if (g.w === l) c.wins++; yield; }
    top.sort((a, b) => b.wins - a.wins || b.margin - a.margin); { const tie = top.filter(c => c.wins === top[0].wins).length; for (let i = R.round % (tie || 1); i > 0; i--) top.splice(tie - 1, 0, top.shift()); } // equally good answers take turns, so the advice varies
    if (top[0] && top[0].wins >= 3 && top[0].wins > again[l]) res.swap = { from: out.id, fromN: out.n, to: top[0].id, n: top[0].n, wins: top[0].wins };
    if (res.swap && top[1] && top[1].wins >= 3 && top[1].wins > again[l]) res.also = { to: top[1].id, n: top[1].n, wins: top[1].wins }; return res;
  }
  const HINTS = { // true of the engine, so check sim.js before changing a number
    mailroom: 'Compliance officers stop about seven in ten shots that come from the front.', caller: 'Compliance officers stop about seven in ten shots that come from the front.', rainmaker: 'Cash is a lot of small shots, and a compliance officer blocks about seven in ten of them.', designer: 'Compliance officers block most swatches. So does standing behind one.',
    consultant: 'Only people within about five metres of a consultant fall asleep, so shoot from further out.', influencer: 'The ring light reaches about five metres. Throwers outrange it.', senior: 'Rubber ducks hurt everyone in a two metre circle. Spread people out.', cmo: 'T-shirts hurt everyone in a two metre circle. Spread people out.', mediator: 'Mediators stand at the back. An exec assistant leaps straight to them.',
    hrdirector: 'Pink slips only eject people who are already hurt. A mediator keeps yours above the line.', ceo: 'The CEO is slow. Throwers get a lot of shots in on the walk over.', chairman: 'Chairs fly through a whole row. Do not line people up.', lawyer: 'Lawyers freeze one person at a time. Lots of cheap hires waste their letters.', closer: 'The closer sends people flying. Keep away from ledges and use numbers.', tenx: '10x engineers get stronger the longer they live, because they fork. Hit them early.', cfo: 'The axe hits everyone in reach. Throwers never have to be in reach.', compliance: 'Binders only block from the front. Bugs and wet floors ignore them.', janitor: 'Wet floors only trip people who walk on them. Throwers stay dry.' };

  // Notes for one player over the whole match.
  function notes(rounds, t) {
    const N = rounds[0].names, o = 1 - t, all = {}, foe = {}, tips = []; for (const R of rounds) { for (const e of R.types[t]) { const a = all[e.id] = all[e.id] || { id: e.id, n: 0, spent: 0, work: 0, kos: 0 }; a.n += e.n; a.spent += e.spent; a.work += e.dmg + e.heal; a.kos += e.kos; } for (const e of R.types[o]) foe[e.id] = (foe[e.id] || 0) + e.dmg; }
    const v = Object.values(all).filter(a => a.spent).map(a => ({ ...a, value: a.work / a.spent * 100 })).sort((a, b) => b.value - a.value), avg = v.reduce((n, a) => n + a.work, 0) / v.reduce((n, a) => n + a.spent, 0) * 100, best = v.find(a => a.n > 1 || v.length < 3) || v[0], worst = v.filter(a => a.spent > 0).slice(-1)[0];
    const swaps = rounds.filter(R => R.winner === o && R.what && R.what.swap); if (swaps.length) { const R = swaps.sort((a, b) => b.what.swap.wins - a.what.swap.wins)[0], s = R.what.swap; tips.push(`In round ${R.round + 1}, swapping ${count(s.fromN, s.from)} for ${count(s.n, s.to)} won ${s.wins} of ${R.what.of} replays.`); }
    if (best && best.value > avg * 1.15) tips.push(`Hire more ${some(2, best.id)}. They did ${(best.value / avg).toFixed(1)} times your average work per dollar.`);
    if (worst && best !== worst && worst.value < avg * .6) tips.push(`Think twice about ${some(2, worst.id)}. ${money(worst.spent)} went on them for ${pct(worst.value / avg)} of your average return.`);
    const spare = rounds.reduce((n, R) => n + Math.max(0, R.budget - R.spent[t]), 0), tot = rounds.reduce((n, R) => n + R.budget, 0); if (spare > tot * .06) tips.push(`Spend it all. ${money(spare)} of your budget never got hired.`);
    const f = Object.entries(foe).sort((a, b) => b[1] - a[1]).find(([id]) => HINTS[id]); if (f && f[1] > 0) tips.push(`${N[o]}'s ${some(2, f[0])} hurt you ${f[1] === Math.max(...Object.values(foe)) ? 'the most' : 'a lot'}. ${HINTS[f[0]]}`);
    return { best, worst: worst === best ? null : worst, avg, tips: tips.slice(0, 4) };
  }
  root.Recorder = Recorder; root.Report = { summarise, whatIf, notes, some, count, a1, money, pct, secs, join };
})(typeof window !== 'undefined' ? window : globalThis);
