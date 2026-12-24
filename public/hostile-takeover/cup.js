// Hostile Takeover tournaments: set three teams once, the server plays the bracket, watch the fights whenever.
// Results stay hidden until you have watched a match or asked for its result. The server's side is cup.ts.
(function () {
  const { VERSUS, MAPS, CUP, OPTIONS, flip, DRAW } = DATA, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), num = n => n.toLocaleString('en-US');
  let app, S, v = null, timer = 0, set = null, reel = null; const pick = { size: 4, stake: 0, hours: 0 };
  const call = (op, more) => Versus.call(op, { code: v && v.code, ...more }), link = c => location.origin + '/hostile-takeover#' + c;
  const seen = () => app.store.get('cupseen', {})[v.code] || [], see = k => { const all = app.store.get('cupseen', {}); all[v.code] = [...new Set([...(all[v.code] || []), ...[].concat(k)])]; app.store.set('cupseen', all); };
  const mineList = () => app.store.get('cups', []), remember = c => app.store.set('cups', [c, ...mineList().filter(x => x !== c)].slice(0, 12));
  const wins = m => [0, 1].map(t => m.f.filter(x => x.w === t).length), last = () => v.size - 2, fail = m => { const e = $('cup-error'); if (e) e.textContent = m; };
  const paid = () => Math.round(v.pot * v.bonus), grew = () => v.bonus > 1 ? ` The final turned early, so the pot ${v.bonus === 2 ? 'doubled' : 'grew by 25%'}.` : '';
  const chips = (key, opts) => `<div class="chips" data-key="${key}">${opts.map(([x, t]) => `<button data-v="${x}" aria-pressed="${pick[key] === x}">${t}</button>`).join('')}</div>`;

  // ---- the front page: start one, join one, look in on your own
  function front(msg) {
    clearTimeout(timer); v = null; reel = null; app.go('cup'); if (location.hash) history.replaceState(null, '', location.pathname); const bal = Trophies.me ? Trophies.me.bal : null;
    $('cup-body').innerHTML = `<div class="card"><p>Set a team for three rooms, then get on with your day. The tournament plays itself and you watch the replays whenever you like. Empty places go to teams from the house.</p>
<h3>Teams</h3>${chips('size', CUP.sizes.map(n => [n, n + ' teams']))}<h3>Entry</h3>${chips('stake', OPTIONS.stakes.map(n => [n, n ? num(n) : 'Free']))}<small>${bal === null ? 'Pretend stock options. The winner takes the pot.' : `You have ${num(bal)} options. The winner takes the pot.`}</small>
<h3>Starts</h3>${chips('hours', CUP.hours.map(h => [h, h ? `In ${h === 1 ? '1 hour' : h + ' hours'}` : 'When full']))}<small>You can always start it early yourself.</small>
<button id="cup-new" class="main">Create a tournament</button><label for="cup-code">Or open one with a code</label><div class="row"><input id="cup-code" maxlength="6" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="abcdef"><button id="cup-open">Open</button></div><p id="cup-error" role="alert">${msg ? esc(msg) : ''}</p></div>
${mineList().length ? `<div class="card"><h3>Your tournaments</h3><ul class="mine">${mineList().map(c => `<li><button data-open="${c}"><b>${c}</b><span data-state="${c}">Checking…</span></button></li>`).join('')}</ul></div>` : ''}`;
    for (const c of mineList()) Versus.call('cup-get', { code: c }).then(x => state(c, x.on ? (x.done === null ? 'Being played' : (app.store.get('cupseen', {})[c] || []).includes(x.size - 2) ? `Won by ${x.names[x.done]}` : 'Finished. Replays ready') : `${x.names.filter(Boolean).length} of ${x.size} in`), e => { if (e.status === 404) app.store.set('cups', mineList().filter(x => x !== c)); state(c, e.status === 404 ? 'Gone' : 'Could not check'); });
    if (!Trophies.me) Trophies.refresh();
  }
  const state = (c, t) => { const e = document.querySelector(`[data-state="${c}"]`); if (e) e.textContent = t; };
  async function open(code) { v = { code }; try { show(await call('cup-get')); remember(code); } catch (e) { front(e.message); } }
  function poll() { clearTimeout(timer); if (!v || (v.on && v.done !== null)) return; timer = setTimeout(async () => { if (S.screen !== 'cup' || !v) return; if (document.hidden) return poll(); try { const n = await call('cup-get'); if (S.screen === 'cup' && v && n.code === v.code) { if (JSON.stringify(n.matches) !== JSON.stringify(v.matches) || n.on !== v.on || n.names.join() !== v.names.join() || n.left !== v.left) show(n, true); } } catch (e) { } poll(); }, v.on ? 1500 : 5000); }

  // ---- one tournament
  function show(n, quiet) {
    v = n; if (S.screen !== 'cup') app.go('cup'); if (location.hash !== '#' + v.code) history.replaceState(null, '', location.pathname + '#' + v.code); const typed = quiet && $('cup-name') && $('cup-name').value;
    $('cup-body').innerHTML = v.on ? bracket() : waiting(); if (typed && $('cup-name')) $('cup-name').value = typed; if (!quiet) $('cup').scrollTop = 0; poll();
    Trophies.check('cup', { me: v.me, done: v.done, shown: v.on && seen().includes(last()) });
  }
  const clock = ms => ms > 3600e3 * 1.5 ? `${Math.round(ms / 3600e3)} hours` : ms > 90e3 ? `${Math.round(ms / 60e3)} minutes` : 'a minute';
  function waiting() {
    const here = v.names.filter(Boolean), inn = v.me >= 0; return `<div class="card"><p>${inn ? 'Your teams are in. You can close this now and come back for the replays.' : `Set a team for three rooms to enter.${v.stake ? ` Entry is ${num(v.stake)} options, and the winner takes the pot.` : ''}`} ${v.full ? 'It starts when every place is taken' : `It starts in ${clock(v.left)}, or when every place is taken`}${v.host ? ', or when you say so' : ''}.</p>
${v.pot ? `<p class="pot"><b>${num(v.pot)}</b> in the pot</p>` : ''}<ul class="entrants">${v.names.map(x => `<li class="${x ? '' : 'free'}">${x ? esc(x) : 'Open place'}</li>`).join('')}</ul>
${inn ? '' : `<label for="cup-name">Your name</label><input id="cup-name" maxlength="16" autocapitalize="words" spellcheck="false" value="${esc(Versus.name)}">`}<button id="cup-set" class="${inn ? '' : 'main'}">${inn ? 'Change my teams' : 'Set my three teams'}</button><button id="cup-share" class="${inn && !v.host ? 'main' : ''}">Send invite link</button><span class="link">${esc(link(v.code))}</span>
${v.host && here.length ? `<button id="cup-start" class="${inn ? 'main' : ''}">Start now${here.length < v.size ? ' with house teams' : ''}</button>` : ''}<p id="cup-error" role="alert"></p></div>`;
  }
  // Match k is open to view once you know who is in it, which means both matches feeding it have been seen.
  const feeds = k => k < v.size / 2 ? null : [(k - v.size / 2) * 2, (k - v.size / 2) * 2 + 1], known = (k, s) => { const f = feeds(k); return !f || f.every(x => s.includes(x) && known(x, s)); };
  function bracket() {
    const s = seen(), out = [], stage = k => { const h = v.size / 2; return k === last() ? 'Final' : k < h ? (v.size === 8 ? 'Quarter-finals' : 'Semi-finals') : 'Semi-finals'; }; let head = '';
    if (v.done !== null && s.includes(last())) out.push(`<div class="card champ"><p>Champion</p><h1>${esc(v.names[v.done])}</h1><p>${v.done === v.me ? `That is you.${v.pot ? ` ${num(paid())} options, straight to your account.${grew()}` : ''}` : v.bots[v.done] ? `The house wins.${v.pot ? ' Everyone gets their entry back.' : ''}` : v.pot ? `Takes home ${num(paid())} options.${grew()}` : 'Free coffee for a week.'}</p></div>`);
    for (let k = 0; k <= last(); k++) {
      if (stage(k) !== head) { head = stage(k); out.push(`<h3>${head}</h3>`); } const m = v.matches[k], open = known(k, s), done = s.includes(k), [a, b] = m ? [m.a, m.b] : k < v.size / 2 ? [v.order[k * 2], v.order[k * 2 + 1]] : [-1, -1], nm = t => `<b class="${done && m ? (m.w === t ? 'won' : 'lost') : ''}${t === v.me ? ' me' : ''}">${esc(v.names[t])}</b>`;
      out.push(`<div class="card match">${!open ? '<p class="who">Waiting on the matches above</p>' : `<p class="who">${a < 0 ? 'Being played…' : `${nm(a)} <i>${done && m ? wins(m).join(' to ') : 'against'}</i> ${nm(b)}`}</p>${m ? `<div class="row"><button class="${done ? '' : 'main'}" data-watch="${k}">${done ? 'Watch again' : 'Watch'}</button>${done ? '' : `<button data-show="${k}">Just the result</button>`}</div>` : a < 0 ? '' : '<p>Being played…</p>'}`}</div>`);
    }
    if (v.done !== null && !s.includes(last())) out.push('<button id="cup-all">Show every result</button>'); return out.join('') + `<p id="cup-error" role="alert"></p>${v.v !== VERSUS.v ? '<p>The game has been updated since this was played, so a replay may go differently. The recorded results stand.</p>' : ''}<button id="cup-share">Send the link</button>`;
  }

  // ---- setting three teams, one room after another
  function start() { const n = $('cup-name'); if (n) { const t = n.value.trim(); if (t.length < 3) return fail('Put your name in first, three letters or more.'); Versus.name = t; } const old = v.me >= 0 && v.teams[v.me] || app.store.get('cupteams', null); set = { r: 0, teams: Array.from({ length: CUP.rooms }, (_, r) => old && old[r] ? old[r] : []) }; room(); }
  function room() { const [map, budget] = VERSUS.rounds[set.r]; app.setRoom({ map, budget, army: set.teams[set.r], title: `Room ${set.r + 1} of ${CUP.rooms}: ${MAPS[map].name}`, text: set.r ? 'This team fights here in every match.' : 'You set it once. It fights without you.', go: set.r < CUP.rooms - 1 ? 'Next room' : 'Hand in' }); }
  async function next() {
    if (!S.army.length) return app.toast('Hire somebody first'); set.teams[set.r] = S.army.slice(); app.store.set('cupteams', set.teams); if (set.r < CUP.rooms - 1) { set.r++; return room(); }
    if (set.busy) return; set.busy = true; try { const n = await call('cup-enter', { teams: set.teams }); remember(n.code); set = null; show(n); Trophies.refresh(); } catch (e) { set.busy = false; app.toast(e.message); if (/name|options|full|started/.test(e.message)) { const m = e.message; await open(v.code); fail(m); } }
  }

  // ---- watching a match back, room by room
  function watch(k) { reel = { k, r: 0 }; play(); }
  function play() { const m = v.matches[reel.k], [map, budget] = VERSUS.rounds[reel.r], A = v.teams[m.a][reel.r], B = flip(map, v.teams[m.b][reel.r]); app.replay({ map, budget, seed: v.seeds[reel.k * CUP.rooms + reel.r], armies: [A, B], names: [v.names[m.a], v.names[m.b]], round: reel.r, side: m.b === v.me ? 1 : 0, code: v.code + reel.k, pot: reel.k === last() && [0, 1].some(t => m.f.slice(0, reel.r).filter(x => x.w === t).length + 1 >= CUP.need) ? v.pot : 0 }); }
  function finished(sim) {
    const m = v.matches[reel.k], f = m.f[reel.r], names = [v.names[m.a], v.names[m.b]], done = reel.r === m.f.length - 1, score = [0, 1].map(t => m.f.slice(0, reel.r + 1).filter(x => x.w === t).length), odd = (sim.over.winner === 'draw' ? DRAW : sim.over.winner) !== f.w;
    $('rhead').textContent = done ? `${v.names[m.w]} goes through` : f.w === DRAW ? 'Nobody wins that one' : `${names[f.w]} takes the ${MAPS[VERSUS.rounds[reel.r][0]].name.toLowerCase()}`; if (done && reel.k === last()) $('rhead').textContent = `${v.names[m.w]} wins the tournament`;
    $('rtext').textContent = `${names[0]} ${score[0]}, ${names[1]} ${score[1]}.` + (odd ? ' The game has been updated since, so this replay went differently. The recorded result stands.' : done && score[0] === score[1] ? ' Level on rooms, so it went to a coin toss.' : ''); $('r-next').textContent = done ? 'Back to the bracket' : 'Next room'; if (done) see(reel.k);
  }
  function after() { const m = v.matches[reel.k]; if (reel.r < m.f.length - 1) { reel.r++; return play(); } back(); }
  function back() { reel = null; set = null; if (v && v.names) { app.leaveFight(); show(v); } else front(); }

  function click(e) {
    const b = e.target.closest('button'); if (!b) return; SFX.unlock(); SFX.play('tap'); const g = b.closest('.chips');
    if (g) { pick[g.dataset.key] = +b.dataset.v; for (const c of g.children) c.setAttribute('aria-pressed', c === b); return; }
    if (b.dataset.open) return open(b.dataset.open); if (b.dataset.watch) return watch(+b.dataset.watch); if (b.dataset.show) { see(+b.dataset.show); return show(v, true); }
    ({ 'cup-new': async () => { b.disabled = true; try { v = null; const n = await call('cup-host', pick); remember(n.code); show(n); } catch (x) { fail(x.message); b.disabled = false; } }, 'cup-open': () => { const c = $('cup-code').value.trim().toLowerCase(); if (c.length !== 6) return fail('Tournament codes are six letters.'); open(c); }, 'cup-set': start, 'cup-all': () => { see(v.matches.map((_, k) => k)); show(v, true); $('cup').scrollTop = 0; },
      'cup-share': () => app.share(link(v.code), v.on ? 'Watch the Hostile Takeover tournament' : 'Enter my Hostile Takeover tournament. Set your teams once and it plays itself.'), 'cup-start': async () => { b.disabled = true; try { show(await call('cup-start')); } catch (x) { fail(x.message); b.disabled = false; } } })[b.id]?.();
  }
  window.Cup = { front, open, next, finished, after, back, init(a) { app = a; S = a.S; $('cup-body').addEventListener('click', click); $('cup-body').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'cup-code') $('cup-open').click(); }); } };
})();
