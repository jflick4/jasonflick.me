// Hostile Takeover: the performance review shown after a versus match, or after one round of it.
// report.js decides what is true; this file only lays it out. Names were typed by strangers, so every string goes through esc().
(function () {
  const { byId, MAPS } = DATA, { notes, some, count, pct, money } = Report, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), num = n => Math.round(n).toLocaleString('en-US'), cap = s => s[0].toUpperCase() + s.slice(1);
  let pics = {}, cur = null;
  const face = (id, team) => `<span class="face t${team}">${pics[id] ? `<img alt="" src="${pics[id]}">` : ''}</span>`;

  // ---- replays, one round at a time in a worker so scrolling stays smooth
  const queue = []; let worker = null, job = null;
  function replay(R, done) { if (R.what !== undefined || (job && job.R === R) || queue.some(q => q.R === R)) return; queue.push({ R, done }); next(); }
  function next() {
    if (job || !queue.length) return; job = queue.shift();
    const end = w => { const j = job; job = null; j.R.what = w; j.done(j.R); next(); };
    try { if (!worker) worker = new Worker('whatif.js'); worker.onmessage = e => end(e.data.what); worker.onerror = () => { worker.terminate(); worker = null; end(null); }; worker.postMessage({ key: 0, R: job.R }); } catch (e) { end(null); }
  }

  // ---- pieces
  function tape(rounds) {
    const tot = k => [0, 1].map(t => rounds.reduce((n, R) => n + R[k][t], 0)), sp = tot('spent'), d = tot('dmg'), h = tot('heal');
    const rows = [['Damage done', d, num], ['Knockouts', tot('kos'), num], ['Damage healed', h, num], ['Money spent', sp, money], ['Work per $100', [0, 1].map(t => (d[t] + h[t]) / (sp[t] || 1) * 100), num], ['Seconds knocked out', tot('out'), num]].filter(r => r[1][0] + r[1][1] > 0);
    return `<dl class="tape">${rows.map(([l, v, f]) => { const m = Math.max(v[0], v[1]); return `<div><dt>${l}</dt><dd class="${v[0] > v[1] ? 'more' : ''}">${f(v[0])}</dd><dd class="${v[1] > v[0] ? 'more' : ''}">${f(v[1])}</dd><i class="b0" style="width:${v[0] / m * 50}%"></i><i class="b1" style="width:${v[1] / m * 50}%"></i></div>`; }).join('')}</dl>`;
  }
  const W = 340, H = 120, top = 8;
  function chart(R, i) {
    const L = R.line, n = L.length - 1, hi = Math.max(1, ...L.map(p => Math.max(p[0], p[1]))), x = k => (k / n * W).toFixed(1), y = v => (H - v / hi * (H - top)).toFixed(1), path = t => L.map((p, k) => (k ? 'L' : 'M') + x(k) + ' ' + y(p[t])).join(''), tx = R.turn && Math.min(W, R.turn.t / R.t * W);
    return `<figure class="chart" data-i="${i}"><figcaption>Team health, from 100% to nothing</figcaption><div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(`Team health over ${Math.round(R.t)} seconds. ${R.names[0]} ended on ${pct(R.hp[0])}, ${R.names[1]} on ${pct(R.hp[1])}.`)}">
<path class="grid" d="M0 ${y(1)}H${W}M0 ${y(.5)}H${W}M0 ${H}H${W}"/>${R.turn ? `<path class="turn" d="M${tx.toFixed(1)} 0V${H}"/>` : ''}<path class="l0" d="${path(0)}"/><path class="l1" d="${path(1)}"/></svg><i class="cross"></i>${R.turn ? `<b class="flag" style="${tx > W / 2 ? 'right:' + (100 - tx / W * 100) + '%' : 'left:' + tx / W * 100 + '%'}">Turning point</b>` : ''}</div>
<div class="axis"><span>0 s</span><output></output><span>${Math.round(R.t)} s</span></div></figure>`;
  }
  const team = (R, t) => `<div class="team"><b><i class="dot t${t}"></i>${esc(R.names[t])}</b><ul>${R.types[t].filter(e => e.n).map(e => `<li title="${esc(cap(some(e.n, e.id)))}">${face(e.id, t)}<span>${e.n} ${esc(some(e.n, e.id))}</span></li>`).join('')}</ul></div>`;
  function what(R) {
    const w = R.what; if (w === undefined) return '<p class="wait">Replaying this fight with other teams…</p>'; if (!w) return '';
    const N = R.names, l = 1 - R.winner, top = Math.max(...w.again), who = w.again.indexOf(top), out = [];
    out.push(top === w.of && who < 2 ? `Same teams, ${w.of} replays: ${N[who]} won every one. It was the hiring, not luck.` : `Same teams, ${w.of} replays: ${N[0]} won ${w.again[0]}, ${N[1]} won ${w.again[1]}.${R.winner < 2 && w.again[l] > w.again[R.winner] ? ` ${N[R.winner]} got lucky.` : top > w.of / 2 + 1 ? ' Mostly the hiring, with a little luck.' : ' It could have gone either way.'}`);
    if (R.winner < 2) { const s = w.swap; out.push(s ? `<b>${esc(`${cap(count(s.n, s.to))} instead of ${count(s.fromN, s.from)} would have won ${N[l]} ${s.wins} of ${w.of} replays.`)}</b>${w.also ? ' ' + esc(`${cap(count(w.also.n, w.also.to))} would have won ${w.also.wins}.`) : ''}` : esc(`${w.tried} different swaps for ${N[l]}'s weakest hire were tried and none reliably won. This one needed a bigger rethink.`)); }
    return `<p>${esc(out[0])}</p>${out[1] ? `<p class="${w.swap ? 'fix' : ''}">${w.swap ? face(w.swap.to, l) : ''}<span>${out[1]}</span></p>` : ''}`;
  }
  function turn(R) { const T = R.turn; if (!T) return ''; const l = R.names[1 - R.winner]; return `<p>${esc(`The turn came around ${Math.round(T.t)} seconds in.${T.behind ? ` ${l} had been ahead.` : ''}${T.lost.length ? ` ${l} lost ${Report.join(T.lost)} in about four seconds.` : ''}`)}</p>`; }
  function round(R, i, one) {
    const w = R.winner; return `<article class="round"><header><h3>${one ? '' : `Round ${R.round + 1}: `}${esc(MAPS[R.map].name)}</h3><p>${w < 2 ? `<i class="dot t${w}"></i>${esc(R.names[w])} won` : 'Nobody won'} in ${Math.round(R.t)} seconds. Budget ${money(R.budget)}.</p></header>${chart(R, i)}<div class="teams">${team(R, 0)}${team(R, 1)}</div>
${w < 2 ? `<h4>Why ${esc(R.names[1 - w])} lost</h4><ul class="why">${R.why.map(t => `<li>${esc(t)}</li>`).join('')}</ul>${turn(R)}` : ''}<h4>What if</h4><div class="what" data-w="${i}">${what(R)}</div></article>`;
  }
  function funny(rounds, one) {
    const seen = {}, all = rounds.flatMap(R => R.moments).sort((a, b) => b.score - a.score).filter(m => (seen[m.title] = (seen[m.title] || 0) + 1) <= (one ? 9 : 1)).slice(0, one ? 5 : 8); if (!all.length) return '';
    return `<section class="funny"><h2>Incident reports</h2><ul>${all.map(m => `<li>${face(m.id, m.team)}<div><b>${m.title}</b><p>${esc(m.text)}</p>${one ? '' : `<small>Round ${m.round + 1}</small>`}</div></li>`).join('')}</ul></section>`;
  }
  function roster(rounds) {
    const T = [0, 1].map(t => { const m = {}; for (const R of rounds) for (const e of R.types[t]) { const a = m[e.id] = m[e.id] || { id: e.id, n: 0, lost: 0, spent: 0, dmg: 0, heal: 0, kos: 0 }; for (const k of ['n', 'lost', 'spent', 'dmg', 'heal', 'kos']) a[k] += e[k]; } return Object.values(m).filter(a => a.n).map(a => ({ ...a, value: (a.dmg + a.heal) / a.spent * 100 })).sort((a, b) => b.value - a.value); }), hi = Math.max(1, ...T.flat().map(a => a.value));
    return `<section><h2>Everyone who worked here</h2><p>Ranked by damage and healing for every $100 of salary.</p>${T.map((l, t) => `<h3><i class="dot t${t}"></i>${esc(rounds[0].names[t])}</h3><ol class="roster">${l.map(a => `<li>${face(a.id, t)}<div><b>${esc(cap(some(a.n, a.id)))}</b><strong>${num(a.value)}</strong><i class="b${t}" style="width:${Math.max(1, a.value / hi * 100)}%"></i><small>${a.n} hired, ${a.lost} lost, ${a.kos} ${a.kos === 1 ? 'knockout' : 'knockouts'}, ${num(a.dmg)} damage${a.heal ? `, ${num(a.heal)} healed` : ''}</small></div></li>`).join('')}</ol>`).join('')}</section>`;
  }
  function advice(rounds, me, loser) {
    const order = loser < 2 ? [loser, 1 - loser] : [me, 1 - me];
    return `<section class="advice"><h2>What to do better</h2>${order.map(t => { const a = notes(rounds, t); return `<h3><i class="dot t${t}"></i>${esc(rounds[0].names[t])}</h3>${a.tips.length ? `<ul>${a.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Nothing obvious to fix. Annoying, but there it is.</p>'}`; }).join('')}</section>`;
  }

  function draw() {
    const { rounds, one, me, wins } = cur, N = rounds[0].names, won = [0, 1].map(t => wins ? wins[t] : rounds.filter(R => R.winner === t).length), w = one ? rounds[0].winner : won[0] === won[1] ? 2 : +(won[1] > won[0]), missed = wins ? wins[0] + wins[1] - rounds.filter(R => R.winner < 2).length : 0;
    const best = [0, 1].flatMap(t => { const m = {}; for (const R of rounds) for (const e of R.types[t]) { const a = m[e.id] = m[e.id] || { id: e.id, t, n: 0, dmg: 0, kos: 0 }; a.n += e.n; a.dmg += e.dmg; a.kos += e.kos; } return Object.values(m); }).sort((a, b) => b.dmg - a.dmg)[0];
    $('rv-page').innerHTML = `<header class="hero w${w}"><p>Performance review</p><h1>${w > 1 ? 'Nobody won' : esc(N[w]) + (one ? ' won the round' : ' won the match')}</h1>${one ? '' : `<div class="final"><span>${esc(N[0])}</span><b>${won[0]}</b><b>${won[1]}</b><span>${esc(N[1])}</span></div>`}
<div class="mvp">${face(best.id, best.t)}<p><b>Employee of the ${one ? 'round' : 'match'}</b>${esc(`${N[best.t]}'s ${some(best.n || 2, best.id)}: ${num(best.dmg)} damage, ${best.kos} ${best.kos === 1 ? 'knockout' : 'knockouts'}.`)}</p></div></header>
<section><h2>Who did better</h2><div class="key"><b><i class="dot t0"></i>${esc(N[0])}</b><b>${esc(N[1])}<i class="dot t1"></i></b></div>${tape(rounds)}</section>
<div data-advice>${one ? '' : advice(rounds, me, w < 2 ? 1 - w : 2)}</div>${one ? '' : funny(rounds)}
<section class="rounds">${one ? '' : '<h2>Round by round</h2>'}${missed > 0 ? `<p>${missed === 1 ? 'One round was' : missed + ' rounds were'} not watched on this device, so ${missed === 1 ? 'it is' : 'they are'} missing here.</p>` : ''}${rounds.map((R, i) => round(R, i, one)).join('')}</section>${one ? funny(rounds, true) : ''}${roster(rounds)}`;
    for (const R of rounds) replay(R, cur.saved);
  }
  // A replay finished: fill in that round, and the advice that may quote it, without moving the page under the reader's thumb.
  function fill(R) {
    if (!cur) return; const i = cur.rounds.indexOf(R); if (i < 0) return; const box = $('rv-page').querySelector(`[data-w="${i}"]`); if (!box) return; const keep = el => { const b = el.getBoundingClientRect(), s = $('review'); return () => { if (b.bottom < 0) s.scrollTop += el.getBoundingClientRect().height - b.height; }; };
    let k = keep(box); box.innerHTML = what(R); k(); if (!cur.one) { const a = $('rv-page').querySelector('[data-advice]'), wn = [0, 1].map(t => cur.wins ? cur.wins[t] : cur.rounds.filter(r => r.winner === t).length); k = keep(a); a.innerHTML = advice(cur.rounds, cur.me, wn[0] === wn[1] ? 2 : +(wn[0] > wn[1])); k(); }
  }
  // Read a value off the chart by touching or hovering it.
  $('rv-page').addEventListener('pointermove', probe); $('rv-page').addEventListener('pointerdown', probe); $('rv-page').addEventListener('pointerleave', () => document.querySelectorAll('.chart.on').forEach(c => c.classList.remove('on')));
  function probe(e) { const p = e.target.closest('.plot'); document.querySelectorAll('.chart.on').forEach(c => { if (!p || c !== p.parentNode) { c.classList.remove('on'); c.querySelector('output').textContent = ''; } }); if (!p) return; const c = p.parentNode, R = cur.rounds[+c.dataset.i], b = p.getBoundingClientRect(), n = R.line.length - 1, k = Math.max(0, Math.min(n, Math.round((e.clientX - b.left) / b.width * n))), v = R.line[k]; c.classList.add('on'); p.querySelector('.cross').style.left = k / n * 100 + '%'; c.querySelector('output').textContent = `${(R.t * k / n).toFixed(0)} s: ${R.names[0]} ${pct(v[0])}, ${R.names[1]} ${pct(v[1])}`; }

  window.Review = { replay, fill, open(o) { pics = o.pics; cur = o; $('review').scrollTop = 0; draw(); $('review').scrollTop = 0; } };
})();
