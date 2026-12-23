import * as E from "./economy.js";
import { T, C, halos, pool, dispose, cyl, grp, bake, wear } from "./kit.js";
import { SPOTS, stall, conveyor, ghost } from "./stalls.js";
import { place, festoon, SKY } from "./places.js";
import { crowd } from "./crowd.js";
import { effects } from "./fx.js";
import { invent, model } from "./lab.js";
import { raid, SITES, TWISTS, LEN } from "./raid.js";
import { SKINS, skinOf, look, setEnv, figureMat } from "./skins.js";
import { sound } from "./sound.js";
import { social } from "./social.js";

const $ = (id) => document.getElementById(id), KEY = "midnight-lot-v1", M = E.money, body = document.body;
const ua = navigator.userAgent, touch = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
// Dashboards do not always say Tesla: a wide Linux touch screen that is not Android or ChromeOS is almost surely a car.
const car = /Tesla|QtCarBrowser/i.test(ua) || (/Linux|X11/.test(ua) && !/Android|CrOS/.test(ua) && touch && innerWidth >= 900 && innerWidth > innerHeight);
if (car) { document.documentElement.classList.add("car"); $("parked").hidden = false; }
const still = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false }, calm = () => still.matches;

// ---------- save
function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && o.v === 1 && Array.isArray(o.lv) && isFinite(o.cash)) return Object.assign(E.fresh(), o); } catch (e) { /* first visit, or storage is off */ }
  return E.fresh();
}
let s = load(), wiped = false;
function save() { if (wiped) return; s.seen = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage is off: play on without saving */ } }

// ---------- 3D
let renderer;
try { renderer = new T.WebGLRenderer({ canvas: $("c"), antialias: true, powerPreference: "high-performance" }); } catch (e) { $("play").textContent = "This browser can't show 3D"; throw e; }
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 1, 260);
const hemi = new T.HemisphereLight("#a9d4e6", "#3b3040", 1.35), moon = new T.DirectionalLight("#b9dcf0", 1.7);
moon.position.set(14, 30, -4); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.04;
Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 90 }); scene.add(hemi, moon);
let lamps = SPOTS.map((p, i) => { const l = new T.PointLight(["#ffb45a", "#ffcf86", "#ffd9a0", "#7ff0d0", "#ff8a4a"][i], 0, 11, 1.5); l.position.set(p.x + Math.sin(p.ry) * 2.2, 3, p.z + Math.cos(p.ry) * 2.2); scene.add(l); return l; });
const fx = effects(scene, calm);
const people = crowd(scene, car ? 34 : 42, { sold(i, p) { if (Math.random() < 0.5) fx.burst(p.x, 1.8, p.z, 2, undefined, 0.6); } });
let town, stalls = [], belt, next, lights, bulbs, pops = [], shake = 0;
const box3 = SPOTS.map((p) => new T.Box3(new T.Vector3(p.x - 2.6, 0, p.z - 2.6), new T.Vector3(p.x + 2.6, p.top, p.z + 2.6)));

function relight() {
  const all = [...town.userData.bulbs, ...(lights ? lights.userData.bulbs : [])]; stalls.forEach((g) => g && all.push(...g.userData.bulbs));
  if (bulbs) { scene.remove(bulbs); bulbs.geometry.dispose(); bulbs.material.dispose(); }
  bulbs = halos(scene, all); bulbs.material.uniforms.px.value = pxScale; lamps.forEach((l, i) => { l.intensity = s.lv[i] ? 26 : 0; }); renderer.shadowMap.needsUpdate = true;
}
let trying = null, hdOff = false; // trying: a skin on show in the shop that is not being worn
const outfit = () => trying || { id: s.skin, hd: s.wearHd };
function redress() { // rebuild the stalls in another skin
  [belt, ...stalls].forEach((g) => g && dispose(g)); stalls = []; belt = null; pops = []; sync(false);
  if (!calm()) stalls.forEach((g) => { if (g) g.userData.hit = 0.22; });
}
function sync(pop) { // make the 3D lot match the save
  const o = outfit(); wear(look(o.id, o.hd && !hdOff));
  for (let i = 0; i < 5; i++) if (s.lv[i] && !stalls[i]) { stalls[i] = stall(scene, i, E.PLACES[s.place].stalls[i]); if (pop) pops.push({ g: stalls[i], t: 0 }); }
  if (s.lv[1] && !belt) { belt = conveyor(scene, E.here(s, 0).item); if (pop) pops.push({ g: belt, t: -0.25 }); }
  wear(null); people.uniform(skinOf(o.id).crew);
  if (s.lv[2] && !lights) lights = festoon(scene, "lot");
  if (next) { dispose(next); next = null; } const n = s.lv.indexOf(0); if (n > 0) next = ghost(scene, n);
  people.lv = s.lv; people.menu = E.PLACES[s.place].stalls; relight();
}
function rebuild() {
  [town, belt, next, lights, ...stalls].forEach((g) => g && dispose(g)); stalls = []; pops = []; belt = next = lights = null;
  const id = E.PLACES[s.place].id; town = place(scene, id); scene.background = new T.Color(SKY[id]); scene.fog = new T.Fog(SKY[id], id === "metro" ? 90 : 95, id === "pier" ? 230 : 185);
  hemi.intensity = id === "metro" ? 1.9 : 1.35; people.clear(); people.spawn = town.userData.fx.spawn; sync(false); sky();
}
// the lab turntable is a small scene of its own
const labScene = new T.Scene(); labScene.background = new T.Color("#14303a"); labScene.add(new T.HemisphereLight("#e2f3f7", "#5c4a52", 2.2)); { const l = new T.DirectionalLight("#fff0d8", 2.4); l.position.set(6, 12, 9); labScene.add(l); }
{ const b = grp(labScene); cyl(b, 0, -0.5, 0, 3.6, 0.5, "#17323e", 0, 3.4, 40); cyl(b, 0, -0.62, 0, 3.75, 0.1, C.mint, 1.2, 3.75, 40); cyl(b, 0, -1.6, 0, 40, 0.1, "#122a34", 0, 40, 40); bake(b, false); pool(labScene, 0, 0, 12, "#3fd0a6", 0.35, -1.45); }
let labModel, labItem; function show(it) { labItem = it; if (labModel) dispose(labModel); labModel = model(labScene, it); labModel.userData.t = 0; }

// ---------- camera
const view = { yaw: Math.PI / 4, tilt: 0.62, zoom: 1, x: 0, z: 0, yaw2: Math.PI / 4, tilt2: 0.62, zoom2: 1, x2: 0, z2: 0, hold: 0 };
let W = 1, H = 1, area = { l: 0, t: 0, w: 1, h: 1 }, dprs = [2, 1.5, 1.25, 1, 0.8], q = 0, pxScale = 800;
function size() {
  W = innerWidth; H = innerHeight; const wide = W >= H, p = $("panel").getBoundingClientRect(), t = body.classList.contains("title") || body.classList.contains("raiding");
  area = t ? { l: wide ? W * 0.3 : 0, t: 0, w: wide ? W * 0.7 : W, h: wide ? H : H * 0.6 } : wide ? { l: 0, t: 0, w: W - p.width, h: H } : { l: 0, t: 0, w: W, h: H - p.height };
  const dpr = Math.min(devicePixelRatio || 1, dprs[q]); renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); pxScale = (H * dpr) / (2 * Math.tan((cam.fov * Math.PI) / 360)); if (bulbs) bulbs.material.uniforms.px.value = pxScale;
}
function blockCam(dt) { // the block has its own, wider camera: same angle, but it slides over the streets
  const v = net.view, k = calm() ? 1 : Math.min(1, dt * 4); for (const a of ["x", "z", "zoom"]) v[a] += (v[a + "2"] - v[a]) * k;
  const ppu = (Math.min(area.w / 38, area.h / 26)) * v.zoom, d = H / (2 * Math.tan((cam.fov * Math.PI) / 360) * ppu), yaw = Math.PI / 4, tilt = 0.72; net.ppu = ppu;
  cam.position.set(v.x + Math.sin(yaw) * Math.cos(tilt) * d, 1 + Math.sin(tilt) * d, v.z + Math.cos(yaw) * Math.cos(tilt) * d); cam.far = d + 190; cam.near = Math.max(1, d - 90); cam.aspect = W / H; cam.lookAt(v.x, 1, v.z);
  cam.setViewOffset(W, H, W / 2 - (area.l + area.w / 2), H / 2 - (area.t + area.h / 2) - 20, W, H); cam.updateMatrixWorld(); const f = net.block.scene.fog; f.near = d + 40; f.far = d + 150;
}
function aimCam(dt) {
  const k = calm() ? 1 : Math.min(1, dt * 3.2); for (const a of ["yaw", "tilt", "zoom", "x", "z"]) view[a] += (view[a + "2"] - view[a]) * k;
  const wide = W >= H, lab = body.classList.contains("labbing"), ppu = (lab ? Math.min(area.w / 9.5, area.h / 9) : Math.min(area.w / (wide ? 33 : 29), area.h / 21.5)) * (lab ? 1 : view.zoom);
  const d = H / (2 * Math.tan((cam.fov * Math.PI) / 360) * ppu), sway = calm() || lab ? 0 : Math.sin(now * 0.13) * 0.035, y = lab ? 1.5 : 1.6;
  const yaw = lab ? 0.5 : view.yaw + sway, tilt = lab ? 0.36 : view.tilt; const tx = lab ? 0 : view.x, tz = lab ? 0 : view.z;
  cam.position.set(tx + Math.sin(yaw) * Math.cos(tilt) * d, y + Math.sin(tilt) * d, tz + Math.cos(yaw) * Math.cos(tilt) * d); if (shake > 0 && !calm()) { shake -= dt; cam.position.y += Math.sin(now * 70) * shake * 0.5; }
  cam.far = d + 170; cam.near = Math.max(1, d - 60); cam.aspect = W / H; cam.lookAt(tx, y, tz); cam.setViewOffset(W, H, W / 2 - (area.l + area.w / 2), H / 2 - (area.t + area.h / 2) - (wide || lab ? 0 : 14), W, H);
  if (scene.fog) { scene.fog.near = d + 22; scene.fog.far = d + (E.PLACES[s.place].id === "pier" ? 170 : 95); }
  if (view.hold > 0 && (view.hold -= dt) <= 0) { view.x2 = view.z2 = 0; view.zoom2 = 1; }
}
const V = new T.Vector3(); const screen = (x, y, z) => { V.set(x, y, z).project(cam); return [(V.x * 0.5 + 0.5) * W, (-V.y * 0.5 + 0.5) * H]; };
function float(txt, x, y) { if ($("fx").childElementCount > 14) return; const e = document.createElement("span"); e.textContent = txt; e.style.left = x + "px"; e.style.top = y + "px"; $("fx").append(e); setTimeout(() => e.remove(), 900); }

// drag to look around, pinch or scroll to zoom, tap things in the world
const ptr = new Map(); let moved = 0, pinch = 0; const cv = $("c");
const clampView = () => { view.yaw2 = Math.max(0.12, Math.min(1.45, view.yaw2)); view.tilt2 = Math.max(0.3, Math.min(1.15, view.tilt2)); view.zoom2 = Math.max(0.75, Math.min(2.6, view.zoom2)); };
cv.addEventListener("pointerdown", (e) => { sound.wake(); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } });
cv.addEventListener("pointermove", (e) => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
  if (ptr.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8 && blocking()) net.drag(dx, dy, net.ppu); else if (moved > 8) { view.yaw2 -= dx * 0.005; view.tilt2 += dy * 0.004; } }
  else { moved = 99; const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch && blocking()) net.zoom(d / pinch); else if (pinch) view.zoom2 *= d / pinch; pinch = d; view.hold = 0; } clampView();
});
const drop = (e) => { if (ptr.delete(e.pointerId) && e.type === "pointerup" && moved <= 8 && !ptr.size) touchWorld(e.clientX, e.clientY); pinch = 0; };
cv.addEventListener("pointerup", drop); cv.addEventListener("pointercancel", drop);
cv.addEventListener("wheel", (e) => { e.preventDefault(); if (blocking()) return net.zoom(Math.exp(-e.deltaY * 0.0012)); view.zoom2 *= Math.exp(-e.deltaY * 0.0012); view.hold = 0; clampView(); }, { passive: false });
const ray = new T.Raycaster(), hit = new T.Vector3();
const blocking = () => body.classList.contains("blocking");
function touchWorld(x, y) {
  if (blocking()) { ray.setFromCamera(new T.Vector2((x / W) * 2 - 1, 1 - (y / H) * 2), cam); net.tapped(ray); return; }
  if (body.className) return; const g = people.vip;
  if (g) { const [a, b] = screen(g.x, 1.4, g.z); if (Math.hypot(a - x, b - y) < 58) { golden(g); return; } }
  ray.setFromCamera(new T.Vector2((x / W) * 2 - 1, 1 - (y / H) * 2), cam); let best = -1, d = 1e9;
  box3.forEach((b, i) => { if ((s.lv[i] || (next && s.lv.indexOf(0) === i)) && ray.ray.intersectBox(b, hit)) { const k = hit.distanceTo(cam.position); if (k < d) { d = k; best = i; } } });
  if (best === 0) serve(x, y); else if (best > 0) { if (!s.lv[best]) buy(best); else { tab("lot"); openRow(best); focusOn(best, 1.5); } }
}
function focusOn(i, zoom = 1.7) { view.x2 = SPOTS[i].x * 0.75; view.z2 = SPOTS[i].z * 0.75; view.zoom2 = zoom; view.hold = 2.6; }

// ---------- play
function serve(x, y) {
  const v = E.tap(s) ; E.earn(s, v); s.served++; net.served(); sound.play("tap"); const [a, b] = x === undefined ? screen(SPOTS[0].x + (Math.random() - 0.5) * 2, 5.4, SPOTS[0].z) : [x - 20, y - 40]; float("+" + M(v), a, b); fx.burst(4.6, 2.6, 5.2, 2); if (stalls[0]) stalls[0].userData.hit = 0.16; draw();
}
function golden(p) { const v = Math.max(50 * E.PLACES[s.place].mult, E.rate(s) * 20); E.earn(s, v); s.boost = 20; people.done(p); fx.burst(p.x, 2, p.z, 26); sound.play("gold"); const [a, b] = screen(p.x, 3, p.z); float("+" + M(v), a - 40, b); toast("Big tipper! Double money for 20 seconds."); }
let bulk = false;
const fixCost = (i) => Math.max(50, E.stallRate(s, i) * 30);
function fix(i) { const c = fixCost(i); if (s.cash < c) { sound.play("no"); return; } s.cash -= c; s.down[i] = 0; sound.play("buy"); fx.burst(SPOTS[i].x, 3, SPOTS[i].z, 14); toast(E.here(s, i).name + " is open again."); save(); draw(); }
function buy(i) {
  const was = s.lv[i], n = E.buy(s, i, bulk); if (!n) { sound.play("no"); return; } const p = SPOTS[i];
  if (!was) { sync(true); sound.play("open"); focusOn(i); shake = 0.35; setTimeout(() => fx.burst(p.x, 3, p.z, 34, ["#f2502e", "#ffb23e", "#63d8b4", "#fff3dc"], 1.3), 260); toast(["", E.here(s, 1).built, "Tap a stall to set its price, and try the Lab.", "Raids are open. Check the Raid tab.", "The whole market is open. Save up to move."][i]); if (i === 2) fresh.lab = true; if (i === 3) fresh.raid = true; sky(); paint(); }
  else { sound.play("buy"); if (stalls[i]) stalls[i].userData.hit = 0.2; fx.burst(p.x, p.top * 0.8, p.z, 5); if (Math.floor(was / E.DOUBLE_EVERY) < Math.floor(s.lv[i] / E.DOUBLE_EVERY)) { toast(E.here(s, i).name + " hit level " + Math.floor(s.lv[i] / 25) * 25 + ". It earns double."); fx.burst(p.x, p.top, p.z, 24); sound.play("gold"); } }
  coins(); save(); draw();
}
function coins(quiet) { // pay out any milestones just reached
  const got = E.award(s); if (!got.length) return 0; const n = got.reduce((a, g) => a + g.n, 0); put($("coinN"), String(s.coins)); if (SKINS.some((k) => !s.own[k.id] && k.cost <= s.coins)) fresh.skins = true;
  if (!quiet) setTimeout(() => { toast(`+${n} moon coins. ${got[got.length - 1].why}.`); sound.play("coin"); $("coins").classList.remove("pop"); void $("coins").offsetWidth; $("coins").classList.add("pop"); document.querySelector('[data-tab="skins"]').classList.toggle("new", !!fresh.skins && cur !== "skins"); }, 1500);
  return n;
}
function toast(t) { const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 3600); }
const names = (a) => a.map((i) => E.here(s, i).name.toLowerCase()).join(", ");
function tonight() { // which prices to move, in one line
  const on = [0, 1, 2, 3, 4].filter((i) => s.lv[i]), up = on.filter((i) => E.want(s, i) > 1.15), down = on.filter((i) => E.want(s, i) < 0.85);
  return [up.length ? "Raise: " + names(up) + "." : "", down.length ? "Drop: " + names(down) + "." : ""].filter(Boolean).join(" ") || "Normal crowd, normal prices.";
}
function sky() { const w = E.WEATHER[s.weather], under = E.PLACES[s.place].id === "metro"; fx.rain(w.id === "rain" && !under); $("skyName").textContent = w.name; $("skyTip").textContent = tonight(); }

// ---------- panel
let cur = "lot", row = -1, els = {}; const fresh = {};
const h = (t, o = {}, ...kids) => { const e = document.createElement(t); for (const k in o) { if (k === "on") for (const n in o.on) e.addEventListener(n, o.on[n]); else if (k in e && k !== "list") e[k] = o[k]; else e.setAttribute(k, o[k]); } e.append(...kids.filter((x) => x !== null && x !== undefined)); return e; };
const svg = (d, c) => { const e = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS("http://www.w3.org/2000/svg", "path"); e.setAttribute("viewBox", "0 0 24 24"); e.setAttribute("aria-hidden", "true"); if (c) e.setAttribute("class", c); p.setAttribute("d", d); e.append(p); return e; };
const put = (e, t) => { if (e && e.textContent !== t) e.textContent = t; };
function tab(t) { if (cur === t) return; if (trying) { const o = trying; trying = null; if (o.id !== s.skin || o.hd !== s.wearHd) redress(); } if (cur === "block") net.leave(); cur = t; row = -1; fresh[t] = false; paint(); if (t === "block") net.enter(); $("body").scrollTop = 0; }
function slide(card, on) { const d = card.querySelector(".drawer"); if (!d) return; card.classList.toggle("open", on); card.querySelector(".pick").setAttribute("aria-expanded", String(on)); d.style.height = on ? d.firstChild.offsetHeight + "px" : "0px"; }
function openRow(i) { // the price drawer springs open and the stall itself hops
  const was = row; row = row === i ? -1 : i; draw(); for (const x of els.rows) if (x.i === was || x.i === i) slide(x.card, x.i === row); if (row < 0) return; if (stalls[i]) stalls[i].userData.hit = 0.22; sound.play("tap");
  const c = els.rows[i].card; setTimeout(() => { const p = $("body"), a = c.getBoundingClientRect(), z = p.getBoundingClientRect(); if (row === i && p.scrollBy && (a.bottom > z.bottom || a.top < z.top)) p.scrollBy({ top: a.top - z.top - 10, behavior: calm() ? "auto" : "smooth" }); }, calm() ? 0 : 400);
}
function paint() {
  const b = $("body"), top = b.scrollTop; els = { rows: [] }; b.textContent = ""; body.classList.toggle("labbing", cur === "lab" && s.lv[2] > 0); body.classList.toggle("blocking", cur === "block");
  document.querySelectorAll("#nav button").forEach((n) => { n.classList.toggle("on", n.dataset.tab === cur); n.classList.toggle("new", !!fresh[n.dataset.tab]); if (n.dataset.tab === cur) n.setAttribute("aria-current", "page"); else n.removeAttribute("aria-current"); });
  ({ lot: paintLot, lab: paintLab, raid: paintRaid, move: paintMove, skins: paintSkins, block: net.draw })[cur](b); draw(); size(); if (cur === "block") b.scrollTop = top;
}
function paintLot(b) {
  b.append(h("div", { className: "top" }, h("h2", { textContent: E.PLACES[s.place].name }), h("button", { className: "plain", textContent: "Buy max", "aria-pressed": String(bulk), on: { click(e) { bulk = !bulk; e.currentTarget.setAttribute("aria-pressed", String(bulk)); draw(); } } })));
  E.PLACES[s.place].stalls.forEach((id, i) => {
    const S = E.STOCK[id], sub = h("small"), hint = h("small", { className: "hint", hidden: true }), price = h("span"), n = h("em"), btn = h("button", { className: "buy", on: { click: () => (E.broken(s, i) ? fix(i) : buy(i)) } }, price, n), open = s.lv[i] > 0;
    const pick = h("button", { className: "pick", disabled: !open, "aria-expanded": String(row === i), on: { click: () => { openRow(i); if (row === i) focusOn(i, 1.4); } } }, h("img", { src: `/midnight-lot/img/t_${id}.jpg`, alt: "" }), h("span", {}, h("h3", { textContent: S.name }), sub, hint), open ? svg("M6 9l6 6 6-6", "chev") : null);
    const card = h("div", { className: "stall" }, h("div", { className: "main" }, pick, btn)), r = { i, sub, hint, price, n, btn, card, name: S.name };
    if (open) {
      const out = h("output"), say = h("p"), why = h("p", { className: "why" }), pay = h("b"), k = "p" + i;
      const line = h("div", { className: "queue", "aria-hidden": "true" }, ...[0, 1, 2, 3, 4, 5].map(() => svg("M12 2a4.2 4.2 0 1 1 0 8.4A4.2 4.2 0 0 1 12 2zM5 22v-5a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v5z")), pay);
      Object.assign(r, { out, say, line, pay }); why.append(...guide(i));
      card.append(h("div", { className: "drawer" }, h("div", { className: "price" }, h("label", { htmlFor: k }, "Your price", out),
        h("div", {}, h("input", { id: k, type: "range", min: "0.4", max: "2.4", step: "0.05", value: String(s.price[i]), on: { input(e) { s.price[i] = +e.target.value; draw(); } } }), h("div", { className: "ends", "aria-hidden": "true" }, h("span", { textContent: "Cheap, long queue" }), h("span", { textContent: "Pricey, short queue" }))), line, say, why)));
    }
    els.rows.push(r); b.append(card);
  });
  draw(); if (row >= 0) slide(els.rows[row].card, true);
}
// When this stall can charge more and when it has to charge less, in plain words.
const KIND = ["a clear night", "the rain", "a heat wave", "a cold snap"];
function guide(i) {
  const S = E.here(s, i), list = (f) => [1, 2, 3].filter((k) => f(S.want[k])).map((k) => KIND[k]).join(" or "), up = list((v) => v > 1.15), down = list((v) => v < 0.85), out = [];
  if (up) out.push(h("b", { textContent: "Price up" }), " in " + up + ", when people want it most. ");
  if (down) out.push(h("b", { textContent: "Price down" }), " in " + down + ", or they walk past. ");
  out.push("On a clear night, stay near $" + S.unit + "."); return out;
}
const IDEAS = ["ramen, but it is haunted", "sneakers you can see from space", "bubble tea made of lava", "a toxic burger", "a tiny gold robot", "a frozen dragon plush", "a disco taco", "a hat for a royal frog", "a Tesla made of slime", "headphones for cats"];
let ideas = IDEAS.slice(0, 3), typed = "";
function effect(it) { const p = "+" + Math.round(it.bonus * 100) + "%"; return h("p", {}, h("b", { textContent: p }), " at the " + E.here(s, it.stall).name.toLowerCase() + ", and ", h("b", { textContent: p + " everywhere" }), " " + it.whenText + "."); }
function paintLab(b) {
  b.append(h("h2", { textContent: "Invention Lab", style: "font-size:26px" })); if (!s.lv[2]) { b.append(h("p", { textContent: "Open your third stall first. Then you can invent your own products to sell." })); return; }
  if (!labItem) show(s.book[0] || invent(IDEAS[0]));
  const inp = h("input", { type: "text", maxLength: 60, value: typed, placeholder: "Describe something to sell", "aria-label": "Describe something to sell", autocomplete: "off", on: { input(e) { typed = e.target.value; draw(); }, keydown(e) { if (e.key === "Enter") { e.target.blur(); make(); } } } });
  els.inv = h("button", { className: "big go mint", on: { click: make } });
  b.append(inp, els.inv, h("div", { className: "chips" }, ...ideas.map((t) => h("button", { className: "plain", textContent: t, on: { click() { typed = t; inp.value = t; show(invent(t)); paint(); } } }))));
  const own = s.book.find((x) => x.text.toLowerCase() === labItem.text.toLowerCase()), on = own && s.shelf.some((x) => x.text === own.text);
  b.append(h("div", { className: "item" }, h("h3", { textContent: labItem.name }), h("p", { textContent: labItem.line }), effect(labItem), own ? h("button", { className: "plain", textContent: on ? "Take off the shelf" : s.shelf.length >= E.LAB_SLOTS ? "Swap onto the shelf" : "Put on the shelf", on: { click() { if (on) s.shelf = s.shelf.filter((x) => x.text !== own.text); else { if (s.shelf.length >= E.LAB_SLOTS) s.shelf.shift(); s.shelf.push(own); sound.play("buy"); } save(); paint(); } } }) : h("p", { className: "mut", textContent: "Preview. Invent it to sell it." })));
  if (s.book.length) b.append(h("p", { className: "mut", textContent: `Your inventions (${s.shelf.length} of ${E.LAB_SLOTS} on the shelf)` }), h("div", { className: "chips" }, ...s.book.map((x) => h("button", { className: "plain", textContent: x.name, "aria-pressed": String(s.shelf.some((y) => y.text === x.text)), on: { click() { show(x); typed = ""; paint(); } } }))));
}
function make() {
  const t = typed.trim(); if (!t) return; const it = invent(t), k = E.labCost(s); if (s.book.some((x) => x.text.toLowerCase() === it.text.toLowerCase())) { toast("You already invented that one."); show(it); return paint(); }
  if (s.cash < k) { sound.play("no"); return; } s.cash -= k; s.book.unshift(it); s.book = s.book.slice(0, 24); if (s.shelf.length < E.LAB_SLOTS) s.shelf.push(it); show(it); typed = ""; const i = Math.floor(Math.random() * (IDEAS.length - 2)); ideas = IDEAS.slice(i, i + 3); sound.play("open"); toast(it.name + " is on sale."); save(); paint(); $("body").scrollTop = 0;
}
function paintRaid(b) {
  b.append(h("h2", { textContent: "Raid a rival", style: "font-size:26px" })); if (!s.lv[3]) { b.append(h("p", { textContent: "Open your fourth stall first. Then you can sneak into a rival's place and grab the crate." })); return; }
  const S = SITES[s.site] || SITES[0], W = TWISTS[s.twist] || TWISTS[0]; els.prize = h("b"); els.raid = h("button", { className: "big go tom", on: { click: startRaid } });
  b.append(h("div", { className: "item" }, h("img", { className: "site", src: `/midnight-lot/img/r_${S.id}.jpg`, alt: "" }), h("h3", { textContent: S.name }), h("p", { textContent: S.text }), h("p", {}, h("b", { textContent: W.name + ". " }), W.text), h("p", {}, "The prize is a " + S.loot + ", worth about ", els.prize, ".")), els.raid,
    h("button", { className: "plain", textContent: "Find another target", on: { click() { newTarget(); save(); paint(); } } }), h("p", { textContent: "Run while the guard looks away and freeze when the torch swings round. Jump the cans, because the noise makes them turn. Every loot bag adds 8%." }), h("p", { className: "mut", textContent: s.raids ? `Crates taken so far: ${s.raids}` : "Rivals are run by the computer, so nobody loses anything real." }));
}
function newTarget() { s.site = (s.site + 1 + Math.floor(Math.random() * (SITES.length - 1))) % SITES.length; s.twist = Math.floor(Math.random() * TWISTS.length); }
const coin = (n) => { const e = h("span", { className: "coin" }); e.append($("coins").querySelector("svg").cloneNode(true), String(n)); return e; };
function paintSkins(b) {
  const o = outfit(), k = skinOf(o.id), owned = !!s.own[k.id], hasHd = !!s.hd[k.id], worn = s.skin === k.id && s.wearHd === o.hd, price = (owned ? 0 : k.cost) + (o.hd && !hasHd ? k.hd : 0);
  const show = (id, hd) => { trying = { id, hd }; hdOff = false; redress(); paint(); };
  const wearIt = () => {
    if (s.coins < price) return; s.coins -= price; s.own[k.id] = 1; if (o.hd) s.hd[k.id] = 1; s.skin = k.id; s.wearHd = o.hd; trying = null;
    sound.play(price ? "gold" : "buy"); put($("coinN"), String(s.coins)); stalls.forEach((g, i) => g && fx.burst(SPOTS[i].x, 3, SPOTS[i].z, 12)); save(); paint();
  };
  b.append(h("div", { className: "top" }, h("h2", { textContent: "Skins" }), coin(s.coins)));
  const act = h("button", { className: "big go mint", textContent: worn ? "Wearing it" : !price ? "Wear it" : s.coins >= price ? `Buy for ${price} coins` : `Needs ${price - s.coins} more coins`, disabled: worn || s.coins < price, on: { click: wearIt } });
  b.append(h("div", { className: "item" }, h("h3", { textContent: k.name + (o.hd ? " HD" : "") }),
    h("div", { className: "seg" }, h("button", { textContent: "Standard", "aria-pressed": String(!o.hd), on: { click: () => show(k.id, false) } }), h("button", { textContent: hasHd ? "HD" : `HD, +${k.hd}`, "aria-pressed": String(!!o.hd), on: { click: () => show(k.id, true) } })),
    h("p", { textContent: o.hd ? k.hdText : k.text }), hdOff && o.hd ? h("p", { className: "mut", textContent: "HD is paused because this screen could not keep up." }) : null, act));
  b.append(h("div", { className: "skins" }, ...SKINS.map((x) => h("button", { "aria-pressed": String(x.id === k.id), on: { click: () => show(x.id, x.id === k.id ? o.hd : !!s.hd[x.id]) } }, h("img", { src: `/midnight-lot/img/s_${x.id}.jpg`, alt: "" }), x.name, h("small", { textContent: s.skin === x.id ? "Wearing" : s.own[x.id] ? "Owned" : x.cost + " coins" })))));
  const goals = [[s.got[s.place + ":all"], "Open all five stalls here", E.COINS.all], [s.place > 2, s.place < 3 ? "Move up to the " + E.PLACES[s.place + 1].name.toLowerCase() : "", E.COINS.move], [false, "Every 25 levels on any stall", E.COINS.level]].filter((g) => !g[0]);
  b.append(h("div", { className: "item" }, h("p", {}, h("b", { textContent: "Earn moon coins" })), h("ul", { className: "goals" }, ...goals.map((g) => h("li", {}, g[1], h("b", { textContent: "+" + g[2] }))))), h("p", { className: "mut", textContent: "A skin covers your stalls, your crew and you on raids. Coins are only earned by playing." }));
}
function paintMove(b) {
  b.append(h("h2", { textContent: "Sell up, move up", style: "font-size:26px" })); const n = E.PLACES[s.place + 1];
  E.PLACES.forEach((p, i) => { const bar = i === s.place + 1 ? h("i") : null; if (bar) els.bar = bar; b.append(h("div", { className: "place" }, h("img", { src: `/midnight-lot/img/m_${p.id}.jpg`, alt: "" }), h("div", {}, h("h3", {}, p.name, h("span", { textContent: "x" + p.mult })), h("p", { className: "mut", textContent: i === s.place ? "You are here." : i < s.place ? "Been there, sold that." : p.text }), bar ? h("div", { className: "bar" }, bar) : null))); if (i === s.place + 1) { els.move = h("button", { className: "big go mint", on: { click: askMove } }); els.need = h("p", { className: "mut" }); b.append(els.need, els.move); } });
  if (!n) b.append(h("p", { textContent: "You run the best spot in the city. There is nowhere better, yet." }));
  b.append(h("button", { className: "plain", textContent: "Start the whole game over", on: { click: () => ask("Start over?", "This wipes your lot, your inventions, your money, your coins and your skins.", "Wipe it", () => { wiped = true; try { localStorage.removeItem(KEY); } catch (e) { /* nothing saved */ } location.reload(); }) } }));
}
function draw() { // cheap refresh of whatever is on screen
  const r = E.rate(s); put($("cash"), M(s.cash)); put($("rate"), "+" + M(r) + " a second" + (s.boost > 0 ? " (x2)" : "")); $("cash").parentNode.classList.toggle("x2", s.boost > 0); put($("tapPay"), "+" + M(E.tap(s))); $("nightBar").style.width = (s.clock / E.NIGHT) * 100 + "%";
  for (const x of els.rows || []) {
    const { i } = x, open = E.isOpen(s, i), p = E.plan(s, i, bulk); x.card.classList.toggle("locked", !s.lv[i]); put(x.sub, s.lv[i] ? `Lv ${s.lv[i]}, ${M(E.stallRate(s, i))}/s` : open ? "Ready to build" : "Opens after the " + E.here(s, i - 1).name.toLowerCase());
    x.btn.classList.toggle("ok", p.ok); x.btn.disabled = !open; put(x.price, M(p.c)); put(x.n, s.lv[i] ? "+" + p.n + (p.n > 1 ? " levels" : " level") : "Build"); x.btn.setAttribute("aria-label", `${s.lv[i] ? "Upgrade" : "Build"} ${x.name} for ${M(p.c)}`);
    const bust = E.broken(s, i); x.btn.classList.toggle("fix", bust); if (bust) { put(x.sub, `Broken, back in ${Math.ceil(s.down[i])}s`); put(x.price, M(fixCost(i))); put(x.n, "Fix now"); x.btn.setAttribute("aria-label", `Fix ${x.name} for ${M(fixCost(i))}`); }
    const gap = s.lv[i] ? E.want(s, i) / s.price[i] : 1; x.hint.hidden = gap < 1.15 && gap > 0.87; x.hint.classList.toggle("down", gap < 1); put(x.hint, gap > 1 ? "Raise the price" : "Drop the price");
    if (x.out) {
      const U = E.here(s, i).unit, d = E.demand(s.price[i], E.want(s, i)), now = E.WEATHER[s.weather].say; put(x.out, "$" + (U * s.price[i]).toFixed(U < 10 ? 2 : 0));
      [...x.line.querySelectorAll("svg")].forEach((e, k) => e.classList.toggle("on", k < Math.round(d * 3.4))); put(x.pay, M(E.stallRate(s, i)) + "/s");
      put(x.say, gap > 1.13 ? `${now}, people would pay more. Slide it up.` : d <= 0.05 ? "Nobody is buying at that price. Slide it down." : gap < 0.88 ? `${now}, that is too steep. Slide it down.` : `${now}, that price is right.`);
    }
  }
  if (els.inv) { const k = E.labCost(s), t = typed.trim(); els.inv.disabled = !t || s.cash < k; put(els.inv, t && s.cash < k ? `Needs ${M(k)}` : `Invent it for ${M(k)}`); }
  if (els.raid) { put(els.prize, M(E.raidPrize(s) * (TWISTS[s.twist] || TWISTS[0]).mult)); els.raid.disabled = s.raidAt > 0; put(els.raid, s.raidAt > 0 ? `Lie low for ${Math.ceil(s.raidAt)}s` : "Start the raid"); }
  if (els.move) { const n = E.PLACES[s.place + 1]; els.bar.style.width = Math.min(100, (s.life / n.need) * 100) + "%"; els.move.disabled = !E.canMove(s); put(els.move, E.canMove(s) ? "Move to the " + n.name.toLowerCase() : "Not yet"); put(els.need, `Earn ${M(n.need)} here to move. So far: ${M(s.life)}.`); }
  if (E.canMove(s) && !draw.told) { draw.told = true; fresh.move = true; toast("You can afford to move up. See the Move tab."); document.querySelector('[data-tab="move"]').classList.add("new"); }
}
function modal(title, kids, btns) { $("mTitle").textContent = title; $("mBody").replaceChildren(...kids); $("mBtns").replaceChildren(...btns); $("modal").hidden = false; btns[btns.length - 1].focus(); }
const shut = () => { $("modal").hidden = true; };
function ask(t, p, yes, fn) { modal(t, [h("p", { textContent: p })], [h("button", { className: "plain", textContent: "Cancel", on: { click: shut } }), h("button", { className: "big", textContent: yes, on: { click() { shut(); fn(); } } })]); }
function askMove() { const n = E.PLACES[s.place + 1]; ask("Move to the " + n.name.toLowerCase() + "?", `You sell your stalls and cash. You keep your inventions, and everything earns x${n.mult} from now on. New to build there: ${n.stalls.slice(0, 4).filter((k) => !E.PLACES[s.place].stalls.includes(k)).map((k) => E.STOCK[k].name.toLowerCase()).join(", ")}.`, "Move", () => { if (!E.move(s)) return; draw.told = false; view.zoom = 0.4; rebuild(); coins(); label(); cur = ""; tab("lot"); sound.play("open"); toast("Welcome to the " + n.name.toLowerCase() + "."); save(); }); }
function away() {
  const a = E.awayPay(s); s.seen = Date.now(); if (a.sum < 1) return; E.earn(s, a.sum); if (a.secs < 60) return;
  const hr = Math.floor(a.secs / 3600), mi = Math.floor((a.secs % 3600) / 60); const dl = h("dl"); a.each.forEach((v, i) => v >= 1 && dl.append(h("dt", { textContent: E.here(s, i).name }), h("dd", { textContent: M(v) })));
  modal("The lot stayed open", [h("p", { className: "mut", textContent: `You were gone ${hr ? hr + "h " : ""}${mi}m${a.secs >= E.AWAY_CAP ? " or more, and the crew stops after 10 hours" : ""}. The crew ran it at half speed.` }), h("div", { className: "sum", textContent: M(a.sum) }), dl], [h("button", { className: "big", textContent: "Nice", on: { click: shut } })]);
}

// ---------- raid
let job = null;
function startRaid() { if (s.raidAt > 0 || job) return; sound.wake(); job = raid({ site: s.site, twist: s.twist, crew: skinOf(s.skin).crew, figMat: s.wearHd && !hdOff ? figureMat(s.skin) : null, say: (k) => sound.play(k) }); job.prize = E.raidPrize(s); job.intro = 2.6; body.classList.add("raiding"); $("raidUi").hidden = false; $("run").focus(); size(); }
function endRaid(how) {
  const prize = job.prize * job.loot, S = job.site, bags = job.s.bags, bitten = job.s.bitten; job.end(); job.scene.traverse((o) => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); }); job = null; hold(false); body.classList.remove("raiding"); $("raidUi").hidden = true; s.raidAt = how === "won" ? 180 : 45; if (how === "won") { E.earn(s, prize); s.raids++; newTarget(); sound.play("gold"); fx.burst(0, 4, 6, 40); }
  size(); paint(); save(); modal(how === "won" ? "Made it home" : how === "caught" ? "Caught in the torchlight" : how === "late" ? "Out of time" : "You backed out", [h("p", { textContent: how === "won" ? `You got the ${S.loot}${bags ? ` and ${bags} loot bag${bags > 1 ? "s" : ""}` : ""}.${bitten ? " The dog had some of it." : ""}` : `The ${S.loot} stays where it is. Try again in a minute.` }), ...(how === "won" ? [h("div", { className: "sum", textContent: M(prize) })] : [])], [h("button", { className: "big", textContent: "Back to the lot", on: { click() { shut(); tab("lot"); } } })]);
}
function hold(v) { if (job) job.s.run = v && !job.s.over; $("run").classList.toggle("on", v); }
let runner = null; // the finger that is running, so a second finger can jump
const jump = () => { if (job && job.s.y === 0 && !job.s.over) { job.jump(); $("jump").classList.add("on"); setTimeout(() => $("jump").classList.remove("on"), 160); } };
$("raidUi").addEventListener("pointerdown", (e) => { if (e.target.closest("#raidQuit")) return; e.preventDefault(); if (e.target.closest("#jump")) jump(); else { runner = e.pointerId; hold(true); } });
for (const n of ["pointerup", "pointercancel"]) addEventListener(n, (e) => { if (e.pointerId === runner) { runner = null; hold(false); } }); addEventListener("blur", () => { runner = null; hold(false); });
addEventListener("contextmenu", (e) => { if (touch) e.preventDefault(); });
addEventListener("keydown", (e) => {
  if (job && (e.key === "ArrowUp" || e.key === "w" || ((e.key === " " || e.key === "Enter") && e.target.id === "jump"))) { e.preventDefault(); if (!e.repeat) jump(); return; }
  if (job && (e.key === " " || e.key === "ArrowRight" || e.key === "Enter") && e.target.id !== "raidQuit") { e.preventDefault(); hold(true); } if (e.key === "Escape" && !$("modal").hidden) shut(); }); 
addEventListener("keyup", (e) => { if (job && (e.key === " " || e.key === "ArrowRight" || e.key === "Enter") && e.target.id !== "jump") hold(false); });
$("raidQuit").addEventListener("click", () => job && endRaid("quit"));
function raidFrame(dt) {
  const r = job.s, was = r.look; job.step(dt); if (r.look && !was) sound.play("turn"); if (r.over && !r.done) { r.done = 1.1; sound.play(r.over === "caught" ? "caught" : "buy"); hold(false); }
  const m = r.over === "caught" ? "Caught!" : r.look ? "Freeze!" : r.noise > 0.6 ? "They heard that" : r.warn ? "Careful" : (job.intro -= dt) > 0 ? `${job.site.name}: ${job.twist.name.toLowerCase()}` : r.back ? (job.twist.id === "dog" && !r.bitten ? "Run, dog!" : "Run home") : "Run"; put($("raidMsg"), m); $("raidMsg").classList.toggle("stop", r.look || r.over === "caught"); { const t = Math.max(0, Math.ceil(r.time)); put($("raidTime"), Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0")); };
  const at = (x) => Math.max(0, Math.min(100, (x / LEN) * 100)) + "%"; $("tYou").style.left = at(r.x); $("tCrate").style.left = r.back ? at(r.x) : "100%"; $("tDog").hidden = !(job.twist.id === "dog" && r.back && !r.bitten); $("tDog").style.left = at(r.dogX);
  put($("loot"), M(job.prize * job.loot)); put($("lootN"), `${r.bags} of ${job.bagsTotal} bags`);
  job.view(W / H, (H * renderer.getPixelRatio()) / (2 * Math.tan(Math.PI / 12))); renderer.render(job.scene, job.cam); if (r.done && (r.done -= dt) <= 0) endRaid(r.over);
}

// ---------- loop
let netIn = 0, now = 0, last = 0, slow = 0, frames = 0, spent = 0, vipIn = 40, saveIn = 5, drawIn = 0, playing = false;
function lowerQuality() { // step down until the frame rate holds
  if (outfit().hd && !hdOff && (devicePixelRatio <= 1 || q > 1)) { hdOff = true; redress(); toast("HD is paused to keep the game smooth here."); if (cur === "skins") paint(); return; }
  const d = devicePixelRatio || 1; if (q < 3 && d > dprs[3]) { while (dprs[q] >= d) q++; if (dprs[q] === d) q++; q = Math.min(q, 3); size(); return; } if (lamps.length) { lamps.forEach((l) => scene.remove(l)); lamps = []; hemi.intensity += 0.25; return; } if (q < dprs.length - 1) { q = dprs.length - 1; size(); }
}
function frame(ms) {
  requestAnimationFrame(frame); const raw = (ms - last) / 1000; last = ms; if (!(raw > 0)) return; const dt = Math.min(raw, 0.1); now += dt;
  if (raw < 0.5) { frames++; spent += raw; if (spent > 2) { slow = frames / spent < 34 ? slow + 1 : 0; frames = spent = 0; if (slow >= 2) { slow = 0; lowerQuality(); } } }
  if (playing) { if (E.tick(s, Math.min(raw, 2))) { sky(); toast(`${E.WEATHER[s.weather].name}. ${tonight()}`); draw(); }
    if ((saveIn -= dt) < 0) { saveIn = 5; save(); } if ((drawIn -= dt) < 0) { drawIn = 0.2; draw(); }
    if (!job && (vipIn -= dt) < 0) { vipIn = 70 + Math.random() * 40; if (people.enter(true)) toast("A big tipper is on the lot. Tap the golden customer."); } }
  if (playing && (netIn -= dt) < 0) { netIn = 0.25; net.tick(); }
  if (job) { raidFrame(dt); return; }
  if (blocking() && net.block) { blockCam(dt); net.frame(dt, cam, W, H, area, pxScale); renderer.render(net.block.scene, cam); return; }
  aimCam(dt);
  if (body.classList.contains("labbing") && labModel) { const g = labModel; g.userData.t += dt; g.rotation.y = calm() ? 0.3 : now * 0.7; g.scale.setScalar(labItem.size * (calm() ? 1 : bounce(g.userData.t * 1.6))); renderer.render(labScene, cam); return; }
  people.love = s.price.map((p, i) => Math.min(1.5, E.demand(p, E.want(s, i)))); people.target = Math.min(people.P.length - 2, 4 + s.lv.reduce((a, l) => a + (l ? 5 + Math.min(4, l / 12) : 0), 0));
  people.update(dt, now); fx.update(dt, now); town.userData.fx.move.forEach((f) => f(calm() ? 10 : now)); if (bulbs) bulbs.material.uniforms.t.value = calm() ? 0 : now;
  pops = pops.filter((p) => { p.t += dt; p.g.scale.setScalar(p.t < 0 ? 0.001 : calm() ? 1 : Math.max(0.001, bounce(p.t))); renderer.shadowMap.needsUpdate = true; if (p.t > 1.2) { p.g.scale.setScalar(1); return false; } return true; });
  stalls.forEach((g) => { if (g && g.userData.hit > 0) { g.userData.hit -= dt; const k = Math.max(0, g.userData.hit) * 0.35; g.scale.set(1 + k, 1 - k, 1 + k); } });
  if (belt) belt.userData.bowls.forEach((b, i) => { b.position.x = -1.7 + ((calm() ? i : now * 0.7 + i) % 4) * 0.86; }); if (stalls[4]) stalls[4].userData.beams.forEach((b, i) => { b.rotation.set(-0.55 + Math.sin(now * 1.1 + i) * 0.22, 0, Math.sin(now * 0.9 + i * 1.6) * 0.5); });
  if (next) { const p = E.plan(s, s.lv.indexOf(0), false).ok; next.userData.fill.material.opacity = p ? 0.35 + Math.sin(now * 5) * 0.2 : 0.16; next.userData.edge.material.opacity = p ? 1 : 0.45; }
  renderer.render(scene, cam);
}
const bounce = (t) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(t * 13));

// ---------- other players
const net = social({ state: () => s, h, put, M, toast, modal, shut, sound, $, calm, car, save, tab, repaint: () => { if (!job) paint(); }, badge(t, on) { fresh[t] = !!on; document.querySelector(`[data-tab="${t}"]`).classList.toggle("new", !!on); } });
// ---------- start
const icon = () => { $("mute").innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.500L12 18.500v-13L7.500 9.500z' + (sound.on ? "M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11" : "M16 9.500l5 5M21 9.500l-5 5") + '"/></svg>'; $("mute").setAttribute("aria-pressed", String(sound.on)); };
let gift = 0, quiet = false; try { quiet = localStorage.getItem(KEY + "-mute") === "1"; } catch (e) { /* default to on */ } sound.set(!quiet); icon();
$("mute").addEventListener("click", () => { sound.wake(); sound.set(!sound.on); icon(); try { localStorage.setItem(KEY + "-mute", sound.on ? "0" : "1"); } catch (e) { /* not saved */ } });
$("serve").addEventListener("pointerdown", (e) => { e.preventDefault(); sound.wake(); serve(); }); $("serve").addEventListener("click", (e) => { if (e.detail === 0) serve(); });
document.querySelectorAll("#nav button").forEach((b) => b.addEventListener("click", () => tab(b.dataset.tab)));
const label = () => { $("serve").firstChild.textContent = "Serve a " + E.here(s, 0).item + " "; };
$("coins").addEventListener("click", () => tab("skins"));
$("play").addEventListener("click", () => { sound.wake(); $("splash").hidden = true; body.classList.remove("title"); playing = true; if (s.total > 0) away(); else s.seen = Date.now(); paint(); if (gift) toast(`You had ${gift} moon coins waiting for levels you already finished. See Skins.`); if (!s.total) toast("Tap Serve to sell your first bowl."); net.start(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (playing) save(); } else if (playing) { away(); last = performance.now(); } }); addEventListener("pagehide", () => playing && save());
addEventListener("resize", size); $("c").addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (playing) save(); toast("The 3D view stopped. Reload the page, your lot is saved."); });
const fonts = document.fonts ? Promise.race([document.fonts.load('40px "Lilita One"'), new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
fonts.catch(() => {}).then(() => { setEnv(renderer); gift = coins(true); put($("coinN"), String(s.coins)); label(); rebuild(); size(); view.zoom = calm() ? 1 : 0.55; renderer.compile(scene, cam); $("play").disabled = false; $("play").textContent = s.total > 0 ? "Keep playing" : "Play"; requestAnimationFrame((t) => { last = t; frame(t + 16); }); });
window.midnightLot = { net, get s() { return s; }, people, view, get job() { return job; }, info: () => ({ ...renderer.info.render, q, lamps: lamps.length, car }), sync, rebuild, paint, coins, redress, tab, label, sky, scene, cam, renderer, set hdOff(v) { hdOff = v; } };
