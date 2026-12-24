// Hostile Takeover: the performance review shown after a versus match, or after one round of it.
// report.js decides what is true; this file only lays it out. Names were typed by strangers, so every string goes through esc().
(function () {
  const { byId, MAPS } = DATA, { notes, some, count, pct, money } = Report, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), num = n => Math.round(n).toLocaleString('en-US'), cap = s => s[0].toUpperCase() + s.slice(1);
  let pics = {}, cur = null;
  const face = (id, team) => `<span class="face t${team > 3 ? 'm' : team}">${pics[id] ? `<img alt="" src="${pics[id]}">` : ''}</span>`;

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
    const N = rounds[0].names, S = N.length, tot = k => N.map((_, t) => t).map(t => rounds.reduce((n, R) => n + R[k][t], 0)), sp = tot('spent'), d = tot('dmg'), h = tot('heal');
    const rows = [['Damage done', d, num], ['Knockouts', tot('kos'), num], ['Damage healed', h, num], ['Money spent', sp, money], ['Work per $100', N.map((_, t) => (d[t] + h[t]) / (sp[t] || 1) * 100), num], ['Seconds knocked out', tot('out'), num]].filter(r => Math.max(...r[1]) > 0);
    if (S > 2) return `<dl>${rows.map(([l, v, f]) => { const m = Math.max(...v); return `<div class="group"><dt>${l}</dt>${v.map((x, t) => `<dd class="${x === m ? 'more' : ''}"><span>${esc(N[t])}</span><div><i class="b${t}" style="width:${x / m * 72}%"></i>${f(x)}</div></dd>`).join('')}</div>`; }).join('')}</dl>`;
    return `<dl class="tape">${rows.map(([l, v, f]) => { const m = Math.max(v[0], v[1]); return `<div><dt>${l}</dt><dd class="${v[0] > v[1] ? 'more' : ''}">${f(v[0])}</dd><dd class="${v[1] > v[0] ? 'more' : ''}">${f(v[1])}</dd><i class="b0" style="width:${v[0] / m * 50}%"></i><i class="b1" style="width:${v[1] / m * 50}%"></i></div>`; }).join('')}</dl>`;
  }
  const W = 340, H = 120, top = 8;
  function chart(R, i) {
    const L = R.line, n = L.length - 1, hi = Math.max(1, ...L.flat()), x = k => (k / n * W).toFixed(1), y = v => (H - v / hi * (H - top)).toFixed(1), path = t => L.map((p, k) => (k ? 'L' : 'M') + x(k) + ' ' + y(p[t])).join(''), tx = R.turn && Math.min(W, R.turn.t / R.t * W);
    return `<figure class="chart" data-i="${i}"><figcaption>Team health, from 100% to nothing</figcaption><div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(`Team health over ${Math.round(R.t)} seconds. ${R.names.map((n, t) => `${n} ended on ${pct(R.hp[t])}`).join(', ')}.`)}">
<path class="grid" d="M0 ${y(1)}H${W}M0 ${y(.5)}H${W}M0 ${H}H${W}"/>${R.turn ? `<path class="turn" d="M${tx.toFixed(1)} 0V${H}"/>` : ''}${R.mergers.map(b => `<path class="turn" d="M${(b.t / R.t * W).toFixed(1)} 0V${H}"/>`).join('')}${R.names.map((_, t) => `<path class="l${t}" d="${path(t)}"/>`).join('')}</svg>${R.mergers.map((b, i) => `<b class="flag low" style="bottom:${2 + i * 19}px;${b.t > R.t / 2 ? 'right:' + (100 - b.t / R.t * 100) + '%' : 'left:' + b.t / R.t * 100 + '%'}">Merger ${byId[b.id].name}</b>`).join('')}<i class="cross"></i>${R.turn ? `<b class="flag" style="${tx > W / 2 ? 'right:' + (100 - tx / W * 100) + '%' : 'left:' + tx / W * 100 + '%'}">Turning point</b>` : ''}</div>
<div class="axis"><span>0 s</span><output></output><span>${Math.round(R.t)} s</span></div></figure>`;
  }
  const team = (R, t) => !R.hired[t] ? `<div class="team"><b><i class="dot t${t}"></i>${esc(R.names[t])}</b><p>Out of the office.</p></div>` : `<div class="team"><b><i class="dot t${t}"></i>${esc(R.names[t])}</b><ul>${R.types[t].filter(e => e.n).map(e => `<li title="${esc(cap(some(e.n, e.id)))}">${face(e.id, t)}<span>${e.n} ${esc(some(e.n, e.id))}</span></li>`).join('')}</ul></div>`;
  function what(R) {
    const w = R.what; if (w === undefined) return '<p class="wait">Replaying this fight with other teams…</p>'; if (!w) return '';
    const N = R.names, S = N.length, best = Math.max(...w.again), who = w.again.indexOf(best), again = `Same teams, ${w.of} replays: `, tally = N.map((n, t) => `${n} won ${w.again[t]}`).filter((_, t) => S === 2 || w.again[t]).join(', '), beaten = R.winner < S && w.again.some(n => n > w.again[R.winner]);
    let out = `<p>${esc(best === w.of ? `${again}${N[who]} won every one. It was the hiring, not luck.` : `${again}${tally}.${beaten ? ` ${N[R.winner]} got lucky.` : S === 2 && best > w.of / 2 + 1 ? ' Mostly the hiring, with a little luck.' : ' It could have gone either way.'}`)}</p>`;
    if (R.winner >= S) return out; let none = [];
    w.swaps.forEach((s, l) => { if (l === R.winner || !R.hired[l]) return; if (!s) { none.push(N[l]); return; } out += `<p class="fix">${face(s.to, l)}<span><b>${esc(`${cap(count(s.n, s.to))} instead of ${count(s.fromN, s.from)} would have won ${N[l]} ${s.wins} of ${w.of} replays.`)}</b>${s.also ? ' ' + esc(`${cap(count(s.also.n, s.also.to))} would have won ${s.also.wins}.`) : ''}</span></p>`; });
    return out + (none.length ? `<p>${esc(`${w.tried} different swaps were tried, and none of them reliably won it for ${Report.join(none)}. That needed a bigger rethink.`)}</p>` : '');
  }
  function turn(R) { const T = R.turn; if (!T) return ''; return `<p>${esc(`The turn came around ${Math.round(T.t)} seconds in, ${pct(T.t / R.t)} of the way through.${T.ahead !== null ? ` ${R.names[T.ahead]} had been ahead.` : ''}${T.lost.length ? ` ${R.names[T.team]} lost ${Report.join(T.lost)} in about four seconds.` : ''}`)}</p>`; }
  function round(R, i, one) {
    const w = R.winner; return `<article class="round"><header><h3>${one ? '' : `Round ${R.round + 1}: `}${esc(MAPS[R.map].name)}</h3><p>${w < R.names.length ? `<i class="dot t${w}"></i>${esc(R.names[w])} won` : 'Nobody won'} in ${Math.round(R.t)} seconds. Budget ${money(R.budget)}.</p></header>${chart(R, i)}<div class="teams">${R.names.map((_, t) => team(R, t)).join('')}</div>
${R.why.map((l, t) => l.length ? `<h4>Why ${esc(R.names[t])} lost</h4><ul class="why">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '').join('')}${turn(R)}<h4>What if</h4><div class="what" data-w="${i}">${what(R)}</div></article>`;
  }
  function funny(rounds, one) {
    const seen = {}, all = rounds.flatMap(R => R.moments).sort((a, b) => b.score - a.score).filter(m => (seen[m.title] = (seen[m.title] || 0) + 1) <= (one || m.team > 3 ? 9 : 1)).slice(0, one ? 5 : 8); if (!all.length) return '';
    return `<section class="funny"><h2>Incident reports</h2><ul>${all.map(m => `<li>${face(m.id, m.team)}<div><b>${m.title}</b><p>${esc(m.text)}</p>${one ? '' : `<small>Round ${m.round + 1}</small>`}</div></li>`).join('')}</ul></section>`;
  }
  function roster(rounds) {
    const T = rounds[0].names.map((_, t) => t).map(t => { const m = {}; for (const R of rounds) for (const e of R.types[t]) { const a = m[e.id] = m[e.id] || { id: e.id, n: 0, lost: 0, spent: 0, dmg: 0, heal: 0, kos: 0 }; for (const k of ['n', 'lost', 'spent', 'dmg', 'heal', 'kos']) a[k] += e[k]; } return Object.values(m).filter(a => a.n).map(a => ({ ...a, value: (a.dmg + a.heal) / a.spent * 100 })).sort((a, b) => b.value - a.value); }), hi = Math.max(1, ...T.flat().map(a => a.value));
    return `<section><h2>Everyone who worked here</h2><p>Ranked by damage and healing for every $100 of salary.</p>${T.map((l, t) => `<h3><i class="dot t${t}"></i>${esc(rounds[0].names[t])}</h3><ol class="roster">${l.map(a => `<li>${face(a.id, t)}<div><b>${esc(cap(some(a.n, a.id)))}</b><strong>${num(a.value)}</strong><i class="b${t}" style="width:${Math.max(1, a.value / hi * 100)}%"></i><small>${a.n} hired, ${a.lost} lost, ${a.kos} ${a.kos === 1 ? 'knockout' : 'knockouts'}, ${num(a.dmg)} damage${a.heal ? `, ${num(a.heal)} healed` : ''}</small></div></li>`).join('')}</ol>`).join('')}</section>`;
  }
  function advice(rounds, me, loser) {
    const all = rounds[0].names.map((_, t) => t), order = [...new Set([loser !== null ? loser : me, me, ...all])].filter(t => rounds.some(R => R.hired[t]));
    return `<section class="advice"><h2>What to do better</h2>${order.map(t => { const a = notes(rounds, t); return `<h3><i class="dot t${t}"></i>${esc(rounds[0].names[t])}</h3>${a.tips.length ? `<ul>${a.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Nothing obvious to fix. Annoying, but there it is.</p>'}`; }).join('')}</section>`;
  }

  // The match so far: rounds won by each, who is top, and who most needs the advice.
  function standing() {
    const { rounds, one, wins } = cur, N = rounds[0].names, won = N.map((_, t) => wins ? wins[t] : rounds.filter(R => R.winner === t).length), hi = Math.max(...won), lo = Math.min(...won), tops = won.filter(n => n === hi).length;
    return { won, w: one ? rounds[0].winner : tops > 1 ? 9 : won.indexOf(hi), loser: hi === lo ? null : won.lastIndexOf(lo) };
  }
  function draw() {
    const { rounds, one, me, wins } = cur, N = rounds[0].names, S = N.length, { won, w, loser } = standing(), missed = wins ? wins.reduce((a, b) => a + b, 0) - rounds.filter(R => R.winner < S).length : 0;
    const best = N.flatMap((_, t) => { const m = {}; for (const R of rounds) for (const e of R.types[t]) { const a = m[e.id] = m[e.id] || { id: e.id, t, n: 0, dmg: 0, kos: 0 }; a.n += e.n; a.dmg += e.dmg; a.kos += e.kos; } return Object.values(m); }).sort((a, b) => b.dmg - a.dmg)[0];
    $('rv-page').innerHTML = `<header class="hero w${w}"><p>Performance review</p><h1>${w >= S ? 'Nobody won' : esc(N[w]) + (one ? ' won the round' : ' won the match')}</h1>${one ? '' : S > 2 ? `<ol class="podium">${won.map((n, t) => [n, t]).sort((a, b) => b[0] - a[0]).map(([n, t]) => `<li><b>${n}</b>${esc(N[t])}</li>`).join('')}</ol>` : `<div class="final"><span>${esc(N[0])}</span><b>${won[0]}</b><b>${won[1]}</b><span>${esc(N[1])}</span></div>`}
<div class="mvp">${face(best.id, best.t)}<p><b>Employee of the ${one ? 'round' : 'match'}</b>${esc(`${N[best.t]}'s ${some(best.n || 2, best.id)}: ${num(best.dmg)} damage, ${best.kos} ${best.kos === 1 ? 'knockout' : 'knockouts'}.`)}</p></div></header>
<section><h2>Who did better</h2>${S > 2 ? '' : `<div class="key"><b><i class="dot t0"></i>${esc(N[0])}</b><b>${esc(N[1])}<i class="dot t1"></i></b></div>`}${tape(rounds)}</section>
<div data-advice>${one ? '' : advice(rounds, me, loser)}</div>${one ? '' : funny(rounds)}
<section class="rounds">${one ? '' : '<h2>Round by round</h2>'}${missed > 0 ? `<p>${missed === 1 ? 'One round was' : missed + ' rounds were'} not watched on this device, so ${missed === 1 ? 'it is' : 'they are'} missing here.</p>` : ''}${rounds.map((R, i) => round(R, i, one)).join('')}</section>${one ? funny(rounds, true) : ''}${roster(rounds)}`;
    for (const R of rounds) replay(R, cur.saved);
  }
  // A replay finished: fill in that round, and the advice that may quote it, without moving the page under the reader's thumb.
  function fill(R) {
    if (!cur) return; const i = cur.rounds.indexOf(R); if (i < 0) return; const box = $('rv-page').querySelector(`[data-w="${i}"]`); if (!box) return; const keep = el => { const b = el.getBoundingClientRect(), s = $('review'); return () => { if (b.bottom < 0) s.scrollTop += el.getBoundingClientRect().height - b.height; }; };
    let k = keep(box); box.innerHTML = what(R); k(); if (!cur.one) { const a = $('rv-page').querySelector('[data-advice]'); k = keep(a); a.innerHTML = advice(cur.rounds, cur.me, standing().loser); k(); }
  }
  // Read a value off the chart by touching or hovering it.
  $('rv-page').addEventListener('pointermove', probe); $('rv-page').addEventListener('pointerdown', probe); $('rv-page').addEventListener('pointerleave', () => document.querySelectorAll('.chart.on').forEach(c => c.classList.remove('on')));
  function probe(e) { const p = e.target.closest('.plot'); document.querySelectorAll('.chart.on').forEach(c => { if (!p || c !== p.parentNode) { c.classList.remove('on'); c.querySelector('output').textContent = ''; } }); if (!p) return; const c = p.parentNode, R = cur.rounds[+c.dataset.i], b = p.getBoundingClientRect(), n = R.line.length - 1, k = Math.max(0, Math.min(n, Math.round((e.clientX - b.left) / b.width * n))), v = R.line[k]; c.classList.add('on'); p.querySelector('.cross').style.left = k / n * 100 + '%'; c.querySelector('output').textContent = `${(R.t * k / n).toFixed(0)} s: ${R.names.map((x, t) => `${x} ${pct(v[t])}`).join(', ')}`; }

  window.Review = { replay, fill, open(o) { pics = o.pics; cur = o; $('review').scrollTop = 0; draw(); $('review').scrollTop = 0; } };
})();
