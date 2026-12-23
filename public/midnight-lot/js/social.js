// Everything between players: staying in step with the server, the Block tab, agents, friends and messages.
import * as E from "./economy.js";
import { T } from "./kit.js";
import { makeBlock, SEAT, GAP } from "./block.js";
import { invent } from "./lab.js";
const NET = "midnight-lot-net", API = "/api/midnight-lot";
const QUICK = ["Hi neighbour!", "Nice lot!", "Love the skin", "Party time?", "Good game", "Truce?", "You asked for it", "That was sneaky", "Thanks!", "Be friends?", "Nice catch", "See you tomorrow"];
const AGENT = {
  burglar: { name: "Burglar", does: "Steals some of their cash.", fee: 30, odds: 75 },
  saboteur: { name: "Saboteur", does: "Breaks one stall for three minutes.", fee: 45, odds: 75 },
  spy: { name: "Spy", does: "Copies one of their inventions for you.", fee: 60, odds: 70 },
};
export function social(X) { // X: what main.js lends us
  const { h, put, M, toast, modal, shut, sound, $, calm, car } = X, s = () => X.state();
  let me = {}; try { me = JSON.parse(localStorage.getItem(NET)) || {}; } catch (e) { /* storage is off */ }
  const made = () => { const a = new Uint8Array(28), c = "abcdefghijklmnopqrstuvwxyz0123456789"; crypto.getRandomValues(a); return [...a].map((x) => c[x % 36]).join(""); };
  if (!/^[a-z0-9]{20,40}$/.test(me.pid || "")) me = { pid: made(), ack: 0, log: [] }; me.log = me.log || [];
  const keep = () => { try { localStorage.setItem(NET, JSON.stringify(me)); } catch (e) { /* a new player each visit, then */ } }; keep();
  let net = null, off = 0, timer = 0, hello = true, fails = 0, busy = false, taps = 0, block = null, pick = null, page = "", friends = null, thread = null, unread = {}, invite = (new URLSearchParams(location.search).get("block") || "").toLowerCase(), els = {}, alarm = null, running = false, follow = "";
  if (!/^[a-z]{5}$/.test(invite)) invite = "";
  const view = { x: 0, z: 0, zoom: 1, x2: 0, z2: 0, zoom2: 1 }, now = () => Date.now() + off, open = () => document.body.classList.contains("blocking");
  const who = (id) => net && net.players.find((p) => p.id === id), mine = () => net && who(net.id), strong = () => s().place > 0 || s().lv[3] > 0;
  const fee = (k) => Math.max(200, E.rate(s()) * AGENT[k].fee), guardFee = () => Math.max(1000, E.rate(s()) * 90) * (1 + (mine() ? mine().guards : 0));
  const left = (t) => { const n = Math.max(0, Math.ceil((t - now()) / 1000)); return n >= 3600 ? Math.ceil(n / 3600) + "h" : n >= 60 ? Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0") : n + "s"; };

  async function call(op, body) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: me.pid, op, ...body }) }); let j = {}; try { j = await r.json(); } catch (e) { /* not our server talking */ }
    if (!r.ok) throw Object.assign(new Error(j.error || "The block can't be reached right now."), { code: r.status }); return j;
  }
  const act = (op, body, then) => call(op, body).then((j) => { if (then) then(j); sync(); return j; }).catch((e) => { sound.play("no"); toast(e.message); });
  function snap() { const v = s(); return { place: v.place, lv: v.lv, skin: v.skin, hd: !!v.wearHd, rate: E.rate(v), cash: v.cash, ideas: (v.shelf.length ? v.shelf : v.book).slice(0, 3).map((x) => x.text) }; }
  async function sync() {
    if (busy || !running) return; busy = true; clearTimeout(timer); const sent = taps; let ok = false;
    try {
      const j = await call("sync", { snap: snap(), ack: me.ack, taps: sent, hello, ...(invite ? { block: invite } : {}) }); ok = true; off = j.now - Date.now(); taps -= sent; fails = 0; hello = false; got(j);
    } catch (e) { fails++; if (e.code === 400 && fails > 3) running = false; if (open() && fails === 1) paint(); } finally { busy = false; }
    const busyBlock = net && (net.live > 1 || net.missions.length); if (running && !document.hidden) timer = setTimeout(sync, !ok ? Math.min(60000, 4000 * fails) : open() || busyBlock ? 4000 : 10000);
  }
  function got(j) {
    const first = !net, before = net; net = j; if (invite) { if (j.missed) toast("That block is full or gone. You are on another one."); else if (!first || j.live > 1) toast("You are on the block."); invite = ""; try { history.replaceState(null, "", location.pathname); } catch (e) { /* fine */ } }
    const ev = j.events.filter((e) => e.n > me.ack); if (ev.length) { me.ack = Math.max(...ev.map((e) => e.n)); ev.forEach(happen); me.log = me.log.slice(0, 20); X.save(); keep(); }
    const v = s(); v.pals = j.players.filter((p) => p.friend === "yes" && p.on).length; if (j.party.until > j.now) { if (!(before && before.party.until > j.now)) { toast("Block party! Everyone earns double for a minute."); sound.play("open"); } v.boost = Math.max(v.boost, (j.party.until - j.now) / 1000); }
    if (before && before.code === j.code) j.players.forEach((p) => { if (!p.bot && p.id !== j.id && p.on && !before.players.some((q) => q.id === p.id && q.on)) toast(p.name + " is on your block."); });
    if (block) { block.set(j.players); if (first || (before && before.code !== j.code)) home(!first); } const threat = j.missions.find((m) => m.to === j.id); if (threat && (!alarm || alarm.id !== threat.id)) { sound.play("turn"); } alarm = threat || null; X.badge("block", (j.asks || Object.keys(unread).length || alarm) && !open());
    if (open() && !typing()) paint();
  }
  const typing = () => { const a = document.activeElement; return a && a.tagName === "INPUT" && $("body").contains(a); };
  const note = (text, extra) => { me.log.unshift({ text, at: Date.now(), ...extra }); };
  function happen(e) { // something another player did, delivered once
    const v = s(), n = e.name, k = e.kind && AGENT[e.kind] ? AGENT[e.kind].name.toLowerCase() : "agent";
    if (e.t === "sent") {
      if (!e.ok) { const t = e.safe ? `${n} was protected, so your ${k} came home with nothing.` : `Your ${k} got nowhere at ${n}'s lot.`; note(t); toast(t); sound.play("caught"); return; }
      let t = ""; if (e.kind === "burglar") { E.earn(v, e.sum); t = `Your burglar took ${M(e.sum)} from ${n}.`; }
      if (e.kind === "saboteur") t = `Your saboteur broke a stall at ${n}'s lot.`;
      if (e.kind === "spy") { const it = e.idea ? invent(e.idea) : null; if (it && !v.book.some((x) => x.text.toLowerCase() === it.text.toLowerCase())) { v.book.unshift(it); v.book = v.book.slice(0, 24); if (v.shelf.length < E.LAB_SLOTS) v.shelf.push(it); t = `Your spy copied ${it.name} from ${n}. It's in your Lab.`; } else { v.boost = Math.max(v.boost, 60); t = `Your spy found no new ideas at ${n}'s lot, but learned a trick. Double money for a minute.`; } }
      note(t); toast(t); sound.play("gold"); hitAt(e.who, true);
    } else if (e.t === "hit") {
      let t = ""; if (!e.ok) t = e.safe ? `${n} sent a ${k}, but your lot was protected.` : `${n} sent a ${k}. Your lot held.`;
      else if (e.kind === "burglar") { const lost = Math.min(v.cash, e.sum); v.cash -= lost; t = `${n}'s burglar took ${M(lost)}.`; }
      else if (e.kind === "saboteur") { const secs = e.secs - (now() - e.at) / 1000; if (secs > 5) { v.down = v.down || [0, 0, 0, 0, 0]; v.down[e.stall] = secs; } t = `${n}'s saboteur broke your ${E.here(v, e.stall).name.toLowerCase()}.`; }
      else if (e.idea) { v.leak = v.leak || {}; const it = invent(e.idea); v.leak[it.text] = 900; t = `${n}'s spy copied ${it.name}. Yours is worth half for 15 minutes.`; } else t = `${n}'s spy looked around and found nothing.`;
      note(t, { who: e.who, bad: e.ok, rev: e.ok && !/^bot/.test(e.who) }); toast(t); sound.play(e.ok ? "caught" : "buy"); if (e.ok) hitAt(net.id, false); X.repaint();
    } else if (e.t === "caught") { const t = `${n} caught your ${k} in the street.`; note(t); toast(t); sound.play("caught"); }
    else if (e.t === "ask") { toast(`${n} wants to be friends.`); friends = null; } else if (e.t === "friends") { toast(`You and ${n} are friends now.`); sound.play("coin"); friends = null; }
    else if (e.t === "say") { toast(`${n}: ${e.text}`); sound.play("tap"); } else if (e.t === "text") { if (page === "thread" && pick === e.who && thread) { thread.push({ text: e.text, t: Date.now() }); } else { unread[e.who] = (unread[e.who] || 0) + 1; toast(`${n}: ${e.text}`); } sound.play("bag"); }
  }
  const hitAt = (id, good) => { const p = who(id); if (block && p) block.fx.burst(SEAT[p.seat].x, 6, SEAT[p.seat].z, 40, good ? undefined : ["#f2502e", "#8fa3ad", "#22313c"], 1.5); };

  // ---------- the block in 3D
  function enter() { if (!block) { block = makeBlock(calm); if (net) block.set(net.players); } home(false); sync(); }
  function look(seat, zoom) { const p = SEAT[seat]; view.x2 = p.x; view.z2 = p.z; if (zoom) view.zoom2 = zoom; }
  function home(fast) { const p = mine(); if (p) look(p.seat, car ? 1 : 0.85); if (!fast) { view.x = view.x2; view.z = view.z2; view.zoom = 0.45; } }
  function drag(dx, dy, ppu) { follow = ""; const a = Math.PI / 4, u = -dx / ppu, v = -dy / ppu / Math.sin(0.72); view.x2 += u * Math.cos(a) + v * Math.sin(a); view.z2 += -u * Math.sin(a) + v * Math.cos(a); clamp(); view.x = view.x2; view.z = view.z2; }
  function clamp() { const m = GAP * 1.35; view.x2 = Math.max(-m, Math.min(m, view.x2)); view.z2 = Math.max(-m, Math.min(m, view.z2)); view.zoom2 = Math.max(0.32, Math.min(2.4, view.zoom2)); }
  const tags = {}, V = new T.Vector3(), box = $("tags");
  function tag(key, cls, click) { let e = tags[key]; if (!e) { e = tags[key] = h("button", { className: "tag " + cls, on: { click } }, h("b"), h("span"), h("em")); box.append(e); } e.seen = true; return e; }
  function frame(dt, cam, W, H, area, px) {
    if (!block || !net) { if (block) block.step(dt, now(), [], () => -1, px, -1, false); return; } const seat = (id) => { const p = who(id); return p ? p.seat : -1; }, chase = follow && block.agents[follow], sel = pick && page !== "friends" ? seat(pick) : -1;
    block.step(dt, now(), net.missions, seat, px, sel, net.party.until > now()); if (chase) { view.x2 = chase.x; view.z2 = chase.z; } else if (follow && !net.missions.some((m) => m.id === follow)) follow = ""; for (const k in tags) tags[k].seen = false;
    const place = (e, x, y, z) => { V.set(x, y, z).project(cam); const X1 = (V.x * 0.5 + 0.5) * W, Y1 = (-V.y * 0.5 + 0.5) * H, ok = V.z < 1 && X1 > area.l - 40 && X1 < area.l + area.w + 40 && Y1 > area.t - 20 && Y1 < area.t + area.h + 30; e.style.visibility = ok ? "visible" : "hidden"; if (ok) e.style.transform = `translate(${X1.toFixed(1)}px,${Y1.toFixed(1)}px) translate(-50%,-100%)`; };
    for (const p of net.players) { const e = tag(p.id, "", () => choose(p.id)), o = block.plots[p.seat], said = p.say && now() - p.say.t < 12000 ? p.say.q : ""; e.classList.toggle("on", p.on); e.classList.toggle("me", p.id === net.id); e.classList.toggle("sel", p.id === pick); put(e.children[0], p.id === net.id ? p.name + " (you)" : p.name); put(e.children[1], p.bot ? "Computer" : p.safe > now() ? "Protected " + left(p.safe) : p.on ? "Playing now" : "Away"); put(e.children[2], said); e.children[2].hidden = !said; place(e, SEAT[p.seat].x, (o ? o.y : 0) + 8.4, SEAT[p.seat].z); }
    for (const id in block.agents) { const a = block.agents[id], m = a.m, foe = m.to === net.id, own = m.from === net.id, e = tag(id, "agent", () => foe && grab(m)); e.classList.toggle("foe", foe); put(e.children[0], foe ? "Catch!" : own ? "Your " + m.kind : AGENT[m.kind].name); put(e.children[1], left(m.t1)); e.children[2].hidden = true; place(e, a.x, a.y + 3.6, a.z); }
    for (const k in tags) if (!tags[k].seen) { tags[k].remove(); delete tags[k]; }
  }
  function tapped(ray) { // tapped the world rather than a label
    if (!net) return; const o = ray.ray.origin, d = ray.ray.direction, k = (2 - o.y) / d.y, x = o.x + d.x * k, z = o.z + d.z * k; for (const id in block.agents) { const a = block.agents[id]; if (a.m.to === net.id && Math.hypot(a.x - x, a.z - z) < 4) return grab(a.m); }
    const p = net.players.find((q) => Math.abs(SEAT[q.seat].x - x) < 14 && Math.abs(SEAT[q.seat].z - z) < 14); if (p) choose(p.id); else { pick = null; page = ""; paint(); }
  }
  function choose(id) { const p = who(id); if (!p) return; follow = ""; pick = id; page = ""; look(p.seat, Math.max(view.zoom2, 0.95)); sound.play("tap"); paint(); $("body").scrollTop = 0; }
  function grab(m) { if (m.busy) return; m.busy = true; act("catch", { id: m.id }, (j) => { const sum = Math.max(300, E.rate(s()) * 30); E.earn(s(), sum); net.missions = net.missions.filter((x) => x.id !== m.id); alarm = null; const t = `You caught ${j.name}'s ${AGENT[j.kind].name.toLowerCase()} and kept their ${M(sum)} fee.`; note(t); keep(); toast(t); sound.play("gold"); hitAt(net.id, true); paint(); }); }
  function banner() { // someone is on their way to your lot, whichever screen you are on
    const b = $("alarm"), m = alarm && alarm.t1 > now() ? alarm : null; b.hidden = !m || document.body.classList.contains("title") || document.body.classList.contains("raiding"); if (!m) return; const p = who(m.from); put($("alarmText"), `${p ? p.name : "Somebody"} sent a ${m.kind}. ${left(m.t1)}`); put($("alarmGo"), open() ? "Show me" : "Catch them");
  }
  $("alarmGo").addEventListener("click", () => { if (!open()) X.tab("block"); const a = block && alarm && block.agents[alarm.id]; const p = mine(); follow = alarm ? alarm.id : ""; if (a) { view.x2 = a.x; view.z2 = a.z; view.zoom2 = 1.1; } else if (p) look(p.seat, 0.8); });

  // ---------- the panel
  const btn = (text, click, o = {}) => h("button", { className: "plain", textContent: text, on: { click }, ...o }), head = (t, extra) => h("div", { className: "top" }, h("h2", { textContent: t }), extra || null);
  const back = (to) => btn("Back", () => { page = to || ""; if (!to) pick = null; paint(); });
  function paint() { if (open()) X.repaint(); }
  function draw(b) {
    els = {}; if (!net) { b.append(head("Your block"), h("p", { textContent: fails ? "The block can't be reached right now. Your own lot keeps running, and this will retry by itself." : "Finding you a spot on a block." })); return; }
    if (page === "friends") return drawFriends(b); if (page === "thread") return drawThread(b); if (page === "name") return drawName(b); if (pick && who(pick) && pick !== net.id) return drawPlayer(b, who(pick));
    const m = mine() || { guards: 0, safe: 0 }, foes = net.players.filter((p) => p.id !== net.id), n = Object.keys(unread).length + net.asks;
    b.append(head("Your block", btn(n ? `Friends (${n})` : "Friends", () => { page = "friends"; friends = null; paint(); })));
    b.append(h("div", { className: "item" }, h("div", { className: "row" }, h("h3", { textContent: net.name, style: "flex:1;min-width:0" }), btn("Rename", () => { page = "name"; paint(); })), h("p", { className: "mut", textContent: s().pals ? `Friends playing here: +${Math.min(3, s().pals) * 10}% income.` : "Each friend playing on your block adds 10% to your income, up to 30%." }), h("button", { className: "big go mint", textContent: "Invite someone", on: { click: share } })));
    els.pn = h("i"); els.pt = h("p", { className: "mut" }); b.append(h("div", { className: "item" }, h("p", {}, h("b", { textContent: "Block party. " }), "Every bowl anyone serves fills this. When it's full, the whole block earns double for a minute."), h("div", { className: "bar" }, els.pn), els.pt));
    b.append(...foes.sort((a, c) => (c.on && !c.bot) - (a.on && !a.bot) || a.bot - c.bot || c.rate - a.rate).map((p) => h("button", { className: "who" + (p.on ? " on" : ""), on: { click: () => choose(p.id) } }, h("i"), h("span", {}, h("b", { textContent: p.name }), h("small", { textContent: (p.bot ? "Computer, " : p.on ? "" : "Away, ") + E.PLACES[p.place].name.toLowerCase() + (p.bot ? "" : `, ${M(p.rate)}/s`) })), net.rev[p.id] ? h("em", { textContent: "Revenge" }) : p.friend === "yes" ? h("em", { className: "pal", textContent: "Friend" }) : null)));
    els.lock = h("button", { className: "plain", style: "flex:1", on: { click: () => act("lock", {}, () => { sound.play("open"); toast("Locked. Nobody can touch your lot for 90 seconds."); }) } }); els.guard = h("button", { className: "plain", style: "flex:1", on: { click: guard } });
    b.append(h("div", { className: "item" }, h("p", {}, h("b", { textContent: "Defend. " }), "Catch agents in the street, lock up, or hire guards. Each guard cuts an agent's odds by 10%."), h("div", { className: "row" }, els.lock, els.guard)));
    if (me.log.length) b.append(h("div", { className: "item" }, h("p", {}, h("b", { textContent: "What happened" })), ...me.log.slice(0, 6).map((l) => h("p", { className: "mut", textContent: l.text })))); tick();
  }
  function tick() { // counters that move between syncs
    banner(); if (!open() || !net) return; const m = mine(), t = now();
    if (els.pn) { const p = net.party, on = p.until > t; els.pn.style.width = (on ? ((p.until - t) / 60000) * 100 : Math.min(100, ((p.n + taps) / p.goal) * 100)) + "%"; put(els.pt, on ? `Party on. ${left(p.until)} to go.` : `${Math.min(p.goal, p.n + taps)} of ${p.goal} bowls. ${net.live > 1 ? net.live + " players serving." : "Only you serving right now."}`); }
    if (els.lock && m) { put(els.lock, m.safe > t ? "Safe " + left(m.safe) : net.lock > t ? "Lock in " + left(net.lock) : "Lock up"); els.lock.disabled = net.lock > t || m.safe > t; put(els.guard, m.guards >= 5 ? "5 guards" : `Guard ${m.guards + 1} for ${M(guardFee())}`); els.guard.disabled = m.guards >= 5 || s().cash < guardFee(); }
    if (els.send) { const p = who(pick), why = !p ? "" : !strong() ? "Open your fourth stall to hire agents." : p.fresh && !p.bot ? "They are still new, so they are off limits." : p.safe > t ? `Protected for ${left(p.safe)}.` : net.missions.some((x) => x.from === net.id) ? "Your agent is on the way." : net.missions.some((x) => x.to === p.id) ? "Someone is already on their way there." : net.cool > t ? `Your agents are resting. ${left(net.cool)}` : ""; put(els.why, why || "They set off right away, and can be caught in the street."); els.send.forEach(([k, e]) => { e.disabled = !!why || s().cash < fee(k); }); }
  }
  function guard() { const f = guardFee(); if (s().cash < f) return; act("guard", {}, () => { s().cash -= f; X.save(); sound.play("buy"); toast("A guard starts tonight."); }); }
  function share() {
    const url = location.origin + "/midnight-lot?block=" + net.code; if (navigator.share && !car) { navigator.share({ title: "Midnight Lot", text: "Come and build next to me.", url }).catch(() => {}); return; }
    const done = () => toast("Link copied. Send it to someone."), say = () => modal("Invite someone", [h("p", { textContent: "Anyone who opens this link lands on your block:" }), h("p", { className: "link", textContent: url.replace(/^https?:\/\/(www\.)?/, "") })], [h("button", { className: "big", textContent: "Done", on: { click: shut } })]); if (navigator.clipboard && !car) navigator.clipboard.writeText(url).then(done, say); else say();
  }
  function drawPlayer(b, p) {
    b.append(head(p.name, back())); b.append(h("div", { className: "item" }, h("p", {}, h("b", { textContent: p.bot ? "Computer neighbour. " : p.on ? "Playing now. " : "Away. " }), `${E.PLACES[p.place].name}, ${p.lv.filter(Boolean).length} stalls, ${p.guards} guard${p.guards === 1 ? "" : "s"}.`), p.bot ? null : h("p", { textContent: `Earning ${M(p.rate)} a second, with ${M(p.cash)} in the till and ${p.ideas} invention${p.ideas === 1 ? "" : "s"} on show.` }), net.rev[p.id] ? h("p", {}, h("b", { textContent: "Revenge. " }), `They hit you. For ${left(net.rev[p.id])} your next agent has better odds and brings back at least what they took.`) : null));
    els.send = []; els.why = h("p", { className: "mut" }); b.append(h("div", { className: "item" }, h("h3", { textContent: "Send an agent" }), ...Object.keys(AGENT).map((k) => { const a = AGENT[k], e = h("button", { className: "buy ok", on: { click: () => send(p, k) } }, h("span", { textContent: M(fee(k)) }), h("em", { textContent: "Send" })), odds = Math.max(20, a.odds - 10 * p.guards + (net.rev[p.id] ? 20 : 0)); els.send.push([k, e]); return h("div", { className: "agentRow" }, h("span", {}, h("b", { textContent: a.name }), h("small", { textContent: `${a.does} ${Math.min(95, odds)}% odds.` })), e); }), els.why));
    if (p.bot) return tick();
    b.append(h("div", { className: "chips" }, ...QUICK.map((q, i) => btn(q, () => act("say", { q: i, who: p.id }, () => { sound.play("tap"); toast("Sent."); })))));
    b.append(h("div", { className: "row wrap" }, p.friend === "yes" ? btn("Message", () => openThread(p.id)) : p.friend === "out" ? btn("Asked to be friends", null, { disabled: true }) : p.friend === "no" ? btn("Unblock", () => act("unfriend", { who: p.id })) : btn(p.friend === "in" ? "Accept friend" : "Add friend", () => act("befriend", { who: p.id }, (j) => toast(j.friend === "yes" ? "You are friends now." : "Friend request sent."))), p.friend === "no" ? null : btn("Block or report", () => ban(p)))); tick();
  }
  function send(p, k) { const f = fee(k); if (s().cash < f) return; act("send", { who: p.id, kind: k }, (j) => { s().cash -= f; X.save(); net.missions.push(j.mission); net.cool = now() + 75000; sound.play("turn"); toast(`Your ${k} is on the way to ${p.name}.`); view.zoom2 = 0.62; const a = mine(); if (a) { view.x2 = (SEAT[a.seat].x + SEAT[p.seat].x) / 2; view.z2 = (SEAT[a.seat].z + SEAT[p.seat].z) / 2; } tick(); }); }
  function leave() { modal("Delete your online player?", [h("p", { textContent: "Your user name, friends and messages are erased, and your lot disappears from the block. The game you have built stays on this device." })], [btn("Cancel", shut), h("button", { className: "big tom", textContent: "Delete", on: { click() { shut(); call("leave").then(() => { running = false; clearTimeout(timer); try { localStorage.removeItem(NET); } catch (e) { /* nothing kept */ } location.reload(); }).catch((e) => toast(e.message)); } } })]); }
  function ban(p) { modal(`Block ${p.name}?`, [h("p", { textContent: "You won't get messages or friend requests from them. Report them too if they were nasty." })], [btn("Cancel", shut), btn("Block", () => { shut(); act("block", { who: p.id }, () => { pick = null; page = ""; }); }), h("button", { className: "big tom", textContent: "Report", on: { click() { shut(); act("block", { who: p.id, report: true }, () => { pick = null; page = ""; toast("Blocked and reported."); }); } } })]); }
  function field(label, go, o = {}) { const i = h("input", { type: "text", "aria-label": label, placeholder: label, autocomplete: "off", ...o, on: { keydown(e) { if (e.key === "Enter") run(); } } }), run = () => { const v = i.value.trim(); if (v) go(v, i); }; return [i, run]; }
  function drawName(b) { const [i, run] = field("Your user name", (v) => act("name", { name: v }, (j) => { net.name = j.name; page = ""; document.activeElement.blur(); toast("You are " + j.name + " now."); paint(); }), { maxLength: 16, value: net.name.length <= 16 ? net.name : "" }); b.append(head("User name", back()), i, h("button", { className: "big go mint", textContent: "Save name", on: { click: run } }), h("p", { className: "mut", textContent: "Everyone on your block sees this. Pick something that isn't your real name." }), btn("Delete my online player", leave)); }
  function drawFriends(b) {
    b.append(head("Friends", back())); const [i, run] = field("Add by user name", (v, e) => act("befriend", { name: v }, (j) => { e.value = ""; e.blur(); friends = null; toast(j.friend === "yes" ? "You are friends now." : "Friend request sent."); paint(); }), { maxLength: 20 }); b.append(h("div", { className: "row" }, i, btn("Add", run)));
    if (!friends) { b.append(h("p", { className: "mut", textContent: "Loading." })); call("friends").then((j) => { friends = j.friends; if (page === "friends") paint(); }).catch((e) => { toast(e.message); }); return; }
    const list = friends.filter((f) => f.state !== "no"); if (!list.length) b.append(h("p", { textContent: "Nobody yet. Add a neighbour from the block, or type a friend's user name." }));
    const redo = () => { friends = null; paint(); }; list.sort((a, c) => (c.state === "in") - (a.state === "in") || c.on - a.on).forEach((f) => b.append(h("div", { className: "item" }, h("p", {}, h("b", { textContent: f.name + ". " }), f.state === "in" ? "Wants to be friends." : f.state === "out" ? "Hasn't answered yet." : f.on ? "Playing now, earning " + M(f.rate) + " a second." : "Away."),
      h("div", { className: "row wrap" }, ...(f.state === "in" ? [btn("Accept", () => act("befriend", { who: f.id }, redo)), btn("No thanks", () => act("unfriend", { who: f.id }, redo))] : f.state === "yes" ? [btn(unread[f.id] ? `Message (${unread[f.id]})` : "Message", () => openThread(f.id)), f.here ? null : f.code ? btn("Join their block", () => { invite = f.code; page = ""; pick = null; toast("Moving over."); sync().then(() => home(true)); }) : null, btn("Remove", () => act("unfriend", { who: f.id }, redo))] : [btn("Take it back", () => act("unfriend", { who: f.id }, redo))])))));
  }
  function openThread(id) { pick = id; page = "thread"; thread = null; delete unread[id]; paint(); call("thread", { who: id }).then((j) => { thread = j.thread; if (page === "thread") paint(); }).catch((e) => { toast(e.message); page = ""; paint(); }); }
  function drawThread(b) {
    const f = who(pick) || (friends || []).find((x) => x.id === pick) || { name: "Friend" }; b.append(head(f.name, back("friends"))); const box = h("div", { className: "talk" }, ...(thread || []).slice(-20).map((m) => h("p", { className: m.me ? "me" : "", textContent: m.text }))); if (thread && !thread.length) box.append(h("p", { className: "mut none", textContent: "Say hi." }));
    const [i, run] = field("Type a message", (v, e) => act("text", { who: pick, text: v }, () => { thread = thread || []; thread.push({ me: true, text: v }); e.value = ""; e.blur(); paint(); }), { maxLength: 140 }); b.append(box, h("div", { className: "row" }, i, btn("Send", run)), h("p", { className: "mut", textContent: "Only friends can type to each other. Links, phone numbers and handles are blocked." })); 
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && running) sync(); else clearTimeout(timer); });
  return { start() { if (running) return; running = true; if (invite) X.tab("block"); sync(); }, enter, leave() { page = ""; pick = null; for (const k in tags) { tags[k].remove(); delete tags[k]; } }, draw, tick, frame, drag, tapped, view, clamp, served() { taps++; }, get net() { return net; }, get block() { return block; }, sync, zoom(k) { view.zoom2 *= k; clamp(); } };
}
