// Hostile Takeover: achievements, and the records page. Achievements are worked out from what really happened in a fight
// and kept on this device. Match records and stock options come from the server (ledger.ts).
(function () {
  const { LEVELS, byId, OPTIONS } = DATA, $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), num = n => Math.round(n).toLocaleString('en-US');
  let app, have = {}, me = null;
  const mine = e => e.sim.units.filter(u => u.team === e.side && !u.clone), left = e => mine(e).filter(u => u.alive).length, spent = e => mine(e).reduce((n, u) => n + u.T.cost, 0);
  // when: battle (any fight you had a side in), round and match (against friends), money, cup
  const ALL = [
    ['first', 'First day survived', 'Win a campaign level.', 'battle', e => e.mode === 'campaign' && e.win],
    ['half', 'Middle management', 'Win five campaign levels.', 'battle', e => e.done.length >= 5],
    ['staff', 'Fully staffed', 'Unlock every hire in the campaign.', 'battle', e => e.mode === 'campaign' && LEVELS.every((L, i) => !L.hire || i <= e.open)],
    ['all', 'Corner office', 'Win every campaign level.', 'battle', e => e.done.length >= LEVELS.length],
    ['craig', 'Works on my machine', 'Beat Craig.', 'battle', e => e.mode === 'campaign' && e.win && LEVELS[e.level].boss],
    ['thrift', 'Under budget', 'Win a campaign level with half the budget unspent.', 'battle', e => e.mode === 'campaign' && e.win && spent(e) <= LEVELS[e.level].budget / 2],
    ['clean', 'Zero turnover', 'Win without losing anybody, with at least four hires.', 'battle', e => e.win && mine(e).length >= 4 && left(e) === mine(e).length],
    ['alone', 'One-person department', 'Win with one person left out of five or more.', 'battle', e => e.win && mine(e).length >= 5 && left(e) === 1],
    ['interns', 'Unpaid labour', 'Win with ten or more interns and nobody else.', 'battle', e => e.win && mine(e).length >= 10 && mine(e).every(u => u.T.id === 'intern')],
    ['email', 'Could have been an email', 'Win in under ten seconds.', 'battle', e => e.win && e.sim.t < 10],
    ['late', 'This meeting ran over', 'Win because time ran out.', 'battle', e => e.win && e.sim.timeout],
    ['hands', 'Micromanager', 'Take control of somebody and win.', 'battle', e => e.win && e.drove],
    ['friend', 'Friendly takeover', 'Win a match against a friend.', 'match', e => e.win],
    ['sweep', 'Clean sweep', 'Win a match without dropping a round.', 'match', e => e.win && e.wins.every((n, t) => t === e.me || !n)],
    ['comeback', 'Turnaround specialist', 'Win a match after being two rounds down.', 'match', e => { let d = 0, low = 0; for (const R of e.rounds) { if (R.winner === e.me) d++; else if (R.winner < 4) d--; low = Math.min(low, d); } return e.win && low <= -2; }],
    ['four', 'Monopoly', 'Win a four-player match.', 'match', e => e.win && e.wins.length === 4],
    ['synergy', 'Synergy', 'Sign a merger and win the round.', 'round', e => e.win && e.R.mergers.some(m => m.by === e.me)],
    ['backfire', 'Read the small print', 'Sign a merger that lets go of more of your people than anyone else\'s.', 'round', e => e.R.mergers.some(m => m.by === e.me && m.lost[e.me] > Math.max(0, ...m.lost.filter((_, t) => t !== e.me)))],
    ['legend', 'Hostile negotiator', 'Have one of your people take out a merger legend.', 'round', e => e.R.mergers.some(m => m.end && m.end[0] === e.me)],
    ['roof', 'Open-door policy', 'See three rivals off the roof in one round.', 'round', e => e.R.count.fall.reduce((n, c, t) => n + (t !== e.me && t < 4 ? c : 0), 0) >= 3],
    ['streak3', 'On a roll', 'Win three matches in a row.', 'money', e => e.best >= 3],
    ['streak10', 'Unstoppable', 'Win ten matches in a row.', 'money', e => e.best >= 10],
    ['vested', 'Vested', 'Win a match with options riding on it.', 'match', e => e.win && e.pot > 0],
    ['ride', 'Let it ride', 'Win a double or nothing.', 'match', e => e.win && e.pot > 0 && e.doubled],
    ['rich', 'Golden parachute', 'Hold 5,000 options.', 'money', e => e.bal >= 5000],
    ['broke', 'Underwater', 'Lose every last option.', 'money', e => e.bal === 0 && !e.riding],
    ['cup', 'Set and forget', 'Enter a tournament.', 'cup', e => e.me >= 0],
    ['cupwin', 'Employee of the year', 'Win a tournament.', 'cup', e => e.shown && e.done !== null && e.done === e.me],
  ].map(([id, name, desc, when, test]) => ({ id, name, desc, when, test }));

  const queue = []; let showing = false;
  function pop() { if (showing || !queue.length) return; showing = true; const a = queue.shift(); $('medal').innerHTML = `<b>${a.name}</b><span>${a.desc}</span>`; $('medal').className = 'on'; SFX.play('win'); setTimeout(() => { $('medal').className = ''; setTimeout(() => { showing = false; pop(); }, 300); }, 3200); }
  function check(when, e) { let any = false; for (const a of ALL) { if (a.when !== when || have[a.id]) continue; let ok = false; try { ok = a.test(e); } catch (x) { } if (ok) { have[a.id] = Date.now(); queue.push(a); any = true; } } if (any) { app.store.set('trophies', have); pop(); } }

  // Fetch the player's own numbers. Everything that shows a balance listens through app.money.
  async function refresh(op = 'me') { try { me = await Versus.call(op); check('money', me); app.money(me); return me; } catch (e) { return null; } }

  const streak = n => n > 1 ? `${n} wins in a row` : n < -1 ? `${-n} losses in a row` : n === 1 ? 'Won the last one' : n === -1 ? 'Lost the last one' : 'No matches yet';
  function draw() {
    const got = ALL.filter(a => have[a.id]).length, p = me, stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
    $('rec-body').innerHTML = `${p ? `<div class="purse"><b>${num(p.bal)}</b><span>stock options${p.riding ? `, and ${num(p.riding)} more riding on something` : ''}</span>${p.bail ? '<button id="rec-bail" class="main">Ask the board for a bailout</button>' : ''}<small>Pretend money. Bet it on a match or a tournament and win it back.</small></div>
<dl class="stats">${stat('Matches won', p.w)}${stat('Matches lost', p.l)}${stat('Win rate', p.w + p.l ? Math.round(p.w / (p.w + p.l) * 100) + '%' : 'None yet')}${stat('Streak', streak(p.streak))}${stat('Best streak', p.best)}${stat('Tournaments won', `${p.cupsWon} of ${p.cups}`)}</dl>
${p.rivals.length ? `<h3>Rivals</h3><ul class="rivals">${p.rivals.map(r => `<li><b>${esc(r.name)}</b><span>${r.w} won, ${r.l} lost</span></li>`).join('')}</ul>` : ''}` : '<p id="rec-wait">Fetching your record…</p>'}
<h3>Achievements, ${got} of ${ALL.length}</h3><ul class="medals">${ALL.slice().sort((a, b) => (have[b.id] ? 1 : 0) - (have[a.id] ? 1 : 0)).map(a => `<li class="${have[a.id] ? 'got' : ''}"><b>${a.name}</b><span>${a.desc}</span></li>`).join('')}</ul>`;
    const b = $('rec-bail'); if (b) b.addEventListener('click', async () => { b.disabled = true; await refresh('bailout'); draw(); });
  }
  window.Trophies = { check, refresh, streak, num, get me() { return me; }, init(a) { app = a; have = a.store.get('trophies', {}); }, async open() { app.go('records'); $('records').scrollTop = 0; draw(); if (!await refresh() && !me) { const w = $('rec-wait'); if (w) w.textContent = 'Could not reach the records office. Your achievements are below.'; } else if (app.S.screen === 'records') draw(); } };
})();
